/**
 * NAR Inference — System One, LM, rules, proposals, reasoning.
 *
 * Extracted from NAR core to reduce file size and improve modularity.
 */

import type { NARConfig } from './config';
import { wireSystemOne, type SystemOneWiring } from './system-one-wiring';
import { createGateRegistry, type GateRegistry } from '@senars/governance/gates/GateRegistry';
import { createDefaultReasoningBudget } from '@senars/governance/gates/KernelBudgetGate';
import type { KernelBudgetGate } from '@senars/governance/gates/KernelBudgetGate';
import { RuleProcessor, loadBuiltinTable, RuleTableStore } from '@senars/rules';
import { LMProposalProducer } from '@senars/proposal/lm-rule-producer';
import { StreamReasoner } from '@senars/stream';
import { ShadowValidator } from '@senars/lm';
import { createTelemetryEmitter, createNarTelemetrySinks } from '@senars/lm/system-one/telemetry';
import { ControlBudgets } from '@senars/kernel/control-budgets';
import type { EventBus } from '@senars/events';
import type { CognitiveController } from '@senars/cognitive';
import type { CognitiveParameters } from '@senars/config/cognitive-parameters';
import { DEFAULT_COGNITIVE_PARAMETERS } from '@senars/config/cognitive-parameters';
import { NARLM } from './nar-lm';
import { createOptionalSubsystems } from '@senars/facade/optional-subsystems';
import type { RLFPLearner } from '@senars/rlfp';
import type { ToolManager } from '@senars/tools';
import type { CognitiveEvent } from '@senars/schemas/cognitive-events';
import { BoundedRing } from '@senars/util/collections';
import { PROPOSAL_LOG_CAPACITY } from '@senars/proposal/lifecycle';
import { ORACLE_OPERATIONS } from '@senars/oracles/oracle';

export interface NarInferenceDeps {
  config: NARConfig;
  eventBus: EventBus;
  memory: any;
  taskManager: any;
  processor: RuleProcessor;
  cognitiveController: CognitiveController;
  controlBudgets: ControlBudgets;
  gates: GateRegistry;
  rng: any;
  rlfp?: RLFPLearner;
}

export class NarInference {
  readonly config: NARConfig;
  readonly eventBus: EventBus;
  readonly processor: RuleProcessor;
  readonly cognitiveController: CognitiveController;
  readonly controlBudgets: ControlBudgets;
  readonly gates: GateRegistry;
  readonly ruleTable: RuleTableStore;
  readonly proposals: LMProposalProducer;
  private readonly proposalLog: BoundedRing<CognitiveEvent>;
  readonly systemOne: SystemOneWiring['systemOne'];
  readonly lm: NARLM;
  #sourceReputation?: any;
  #effectOracles: any;
  #proofMettaProposer?: any;
  #governanceResolver?: any;
  #episodeConsolidator?: any;
  #miningBag?: any;
  #proofRing: any;
  #formalizer: any = null;
  readonly rlfp?: RLFPLearner;

  private readonly emitJudgmentResolved: ReturnType<typeof createTelemetryEmitter>;
  private _lmInitialized = false;

  constructor(deps: NarInferenceDeps) {
    const { config, eventBus, memory, taskManager, processor, cognitiveController, controlBudgets, gates, rng, rlfp } = deps;
    this.config = config;
    this.eventBus = eventBus;
    this.processor = processor;
    this.cognitiveController = cognitiveController;
    this.controlBudgets = controlBudgets;
    this.rlfp = rlfp;
    this.gates = gates;

    this.ruleTable = loadBuiltinTable();
    processor.setConfig({
      memory,
      host: undefined,
      budgets: controlBudgets,
      recorderEnabled: true,
    });
    processor.setEventBus(eventBus);

    const wireResult = wireSystemOne({
      config: this.config,
      lmService: this.config.lmService,
      onJudgmentResolved: (proposition, query) => this.emitJudgmentResolved(proposition, query),
      reputation: () => this.#sourceReputation,
      budgetGate: gates.getBudgetGate() as KernelBudgetGate,
    });
    this.systemOne = wireResult.systemOne;
    const perceptionConfig = wireResult.perceptionConfig;

    gates.initialize({
      initialBudget: createDefaultReasoningBudget(),
      initialAutonomyMode: this.config.initialAutonomyMode ?? 'observe-only',
      perceptionConfig,
    });
    if (this.#sourceReputation) gates.setReputation(this.#sourceReputation);

    const shadowValidator = new ShadowValidator();
    this.proposals = new LMProposalProducer(
      new StreamReasoner({ gates, backendTimeoutMs: cognitiveController.getParams().lm.callTimeoutMs }),
      processor,
      {
        resolves: (narsese) => this.resolves(narsese, memory),
        record: (event) => this.recordProposal(event),
        budgetPort: gates.getBudgetGate() as KernelBudgetGate,
        standingOf: (source) => this.#sourceReputation?.multiplier(source) ?? 1,
        effectHandlers: this.createEffectHandlers(),
        effectIsRetryable: (err) => err instanceof Error && err.message.includes('retry'),
        onEffectOutcome: (outcome, proposal) => {
          this.#sourceReputation?.record(
            (proposal as any).source ?? 'self',
            outcome.ok ? 'confirmed' : 'contradicted'
          );
        },
        trustTable: Object.fromEntries(ORACLE_OPERATIONS.map((op) => [op, 1])) as Record<string, number>,
        shadowValidate: (candidate) => this.shadowValidate(candidate, memory, shadowValidator),
        admitRule: {
          admit: (declaration, admitted) =>
            this.ruleTable.admit(declaration, admitted.revision, admitted.baseRevision, {
              proposalId: admitted.proposalId,
            }),
        },
      }
    );
    processor.setModelRuleWorkSink(this.proposals);

    this.proposalLog = new BoundedRing<CognitiveEvent>(PROPOSAL_LOG_CAPACITY);

    this.lm = new NARLM(
      memory,
      config.providerRegistry,
      config.lmService,
      config.enableBidirectionalFeedback,
      config.enableProactiveEnrichment,
      {
        getDispatcher: () => this.systemOne.dispatcher,
        getManifold: () => this.systemOne.manifold,
        getEmbeddingCache: () => this.systemOne.embeddingCache,
      },
      gates
    );

    this.emitJudgmentResolved = createTelemetryEmitter(
      createNarTelemetrySinks(eventBus)
    );

    const optional = createOptionalSubsystems(config, rng);
    this.#episodeConsolidator = optional.episodeConsolidator;
    this.#miningBag = optional.miningBag;
    this.#proofMettaProposer = optional.proofMettaProposer;
  }

  private createEffectHandlers() {
    return Object.fromEntries(
      ORACLE_OPERATIONS.map((op) => [
        op,
        async (effect: any, proposal: any) => {
          const payload = proposal.payload as any;
          const input = typeof payload?.term === 'string'
            ? payload.term
            : String(payload?.ruleId ?? payload?.name ?? '');
          const out = await this.#effectOracles.call(op as any, {
            operation: op as any,
            args: [input],
          });
          return {
            effectId: effect.id,
            ok: out.meta.error === undefined,
            detail: out.meta.error,
          };
        },
      ])
    );
  }

  private shadowValidate(candidate: any, memory: any, shadowValidator: ShadowValidator): boolean {
    try {
      if (candidate.kind === 'rule') {
        const fn = candidate.proposal.payload.truthFn;
        const { VERIFIER_TRUTH_TABLE } = require('@senars/lm');
        return fn in VERIFIER_TRUTH_TABLE.BINARY_TRUTH || fn in VERIFIER_TRUTH_TABLE.UNARY_TRUTH;
      }
      const { termParser } = require('@senars/nl/formalizer');
      const term = termParser.parse(candidate.term);
      const beliefs = memory.listConcepts?.().flatMap((c: any) => c.getBeliefs()) ?? [];
      return shadowValidator.validate(
        {
          term,
          truth: candidate.truth
            ? require('@senars/kernel/truth').Truth.create(candidate.truth.f, candidate.truth.c)
            : undefined,
        },
        beliefs
      ).valid;
    } catch {
      return false;
    }
  }

  private resolves(narsese: string, memory: any): boolean {
    const { fromNarsese } = require('@senars/nl/formalizer');
    const term = fromNarsese(narsese);
    return term != null && memory.getConcept?.(term) !== undefined;
  }

  private recordProposal(event: CognitiveEvent): void {
    this.proposalLog.push(event);
  }

  getRuleTable(): RuleTableStore {
    return this.ruleTable;
  }

  getProposalLog(): readonly CognitiveEvent[] {
    return this.proposalLog.toArray();
  }

  getSystemOneDispatcher(): any {
    return this.systemOne.dispatcher;
  }

  getSystemOneManifold(): any {
    return this.systemOne.manifold;
  }

  getSystemOneEmbeddingCache(): any {
    return this.systemOne.embeddingCache;
  }

  getSystemOneJudgmentPipeline(): any {
    return this.systemOne.judgmentPipeline;
  }

  getSystemOneDecider(): any {
    return this.systemOne.decider;
  }

  getSystemOneGroundednessGate(): any {
    return this.systemOne.groundednessGate;
  }

  getSystemOneTraceGrader(): any {
    return this.systemOne.traceGrader;
  }

  getSystemOneContrastive(correlationId = 'default'): any {
    return this.systemOne.enabled ? this.systemOne.getContrastive(correlationId) : undefined;
  }

  refreshSystemOneContrastive(episodic?: any): Promise<void> {
    return this.systemOne.refreshContrastive(this as any, episodic);
  }

  getProofMettaProposer(): any {
    return this.#proofMettaProposer;
  }

  getGovernanceResolver(): any {
    if (!this.#governanceResolver) {
      const metaGame = this.games?.getSelfMetaGame?.();
      this.#governanceResolver = metaGame ? new (require('@senars/governance/pipeline')).GovernanceResolver(metaGame) : undefined;
    }
    return this.#governanceResolver;
  }

  getMiningBag(): any {
    return this.#miningBag;
  }

  getEpisodeConsolidator(): any {
    return this.#episodeConsolidator;
  }

  attachEpisodeConsolidatorSink(emit: (episode: any) => Promise<void> | void): void {
    this.#episodeConsolidator?.setSink(emit);
  }

  isSystemOneEnabled(): boolean {
    return this.systemOne.enabled;
  }

  async consolidateLearning(options: { budget?: number } = {}): Promise<void> {
    const { consolidateLearning } = await import('@senars/facade/index');
    return consolidateLearning(this as any, options);
  }

  getLMClient(): any {
    return this.config.lmService;
  }

  getProviderRegistry(): any {
    return this.config.providerRegistry;
  }

  getRLFP(): RLFPLearner | undefined {
    return this.rlfp;
  }

  getProcessor(): RuleProcessor {
    return this.processor;
  }

  getPerceptionGate(): any {
    return this.gates.getPerceptionGate();
  }

  getBudget(): any {
    return (this.gates.getBudgetGate() as KernelBudgetGate).getBudget();
  }

  getLMClientStats() {
    return this.config.lmService?.getStats?.();
  }

  getModelRuleExecutionLog() {
    return this.processor.getModelRuleExecutionLog();
  }

  clearModelRuleExecutionLog() {
    this.processor.clearModelRuleExecutionLog();
  }

  async initializeLM(): Promise<void> {
    if (this._lmInitialized || !this.config.lmService) return;
    const { initializeLMRules } = await import('@senars/facade/index');
    const { LMRules } = await import('@senars/lm');
    initializeLMRules(
      this as any,
      LMRules.createAll(this.config.lmService as never, {
        callTimeoutMs: this.cognitiveController.getParams().lm.callTimeoutMs,
      })
    );
    this._lmInitialized = true;
  }

  async processHypothesisWithFeedback(hypothesis: any): Promise<boolean> {
    return this.lm.processHypothesisWithFeedback?.(hypothesis) ?? false;
  }

  async enrichMemoryWithLM(): Promise<void> {
    await this.lm.enrichMemory?.();
  }

  getEnrichmentStats() {
    return this.lm.getEnrichmentStats?.();
  }

  getFeedbackStats() {
    return this.lm.getFeedbackStats?.();
  }
}