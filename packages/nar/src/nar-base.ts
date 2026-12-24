import { BaseComponent } from '@senars/agent/Lifecycle';
import { type AutonomyHeartbeat } from '@senars/autonomy/index';
import { resolveBagSlot } from '@senars/bag/registration';
import { CognitiveController, createDefaultRegistry } from '@senars/cognitive';
import { DEFAULT_COGNITIVE_PARAMETERS } from '@senars/config/cognitive-parameters';
import { DriveManager } from '@senars/drives';
import type { EventBus } from '@senars/events';
import { GameManager } from '@senars/facade/games';
import { createOptionalSubsystems } from '@senars/facade/optional-subsystems';
import type { SystemOneRuntime } from '@senars/facade/system-one';
import { createGateRegistry, type GateRegistry } from '@senars/governance/gates/GateRegistry';
import { createDefaultReasoningBudget, type KernelBudgetGate } from '@senars/governance/gates/KernelBudgetGate';
import { GovernanceResolver } from '@senars/governance/pipeline';
import { ControlBudgets } from '@senars/kernel/control-budgets';
import { SchemaInductor } from '@senars/learning/schema-induction';
import type { LMService, SeNARSRegistry } from '@senars/lm';
import { resolveEmbeddingGenerator } from '@senars/lm/embedding-runtime';
import type { EmbeddingCache } from '@senars/lm/system-one/embedding-cache';
import type { MiningBag } from '@senars/lm/system-one/hard-negatives';
import { createNarTelemetrySinks, createTelemetryEmitter } from '@senars/lm/system-one/telemetry';
import type { CognitiveDispatcher, JudgmentManifold } from '@senars/lm/system-one/types';
import { LogStoreStatePersister } from '@senars/log/StatePersister';
import type { LogStore } from '@senars/log/store';
import { type DerivationTopicState, type GateTopicState } from '@senars/log/topics';
import { Memory } from '@senars/memory';
import type { EpisodeConsolidator } from '@senars/memory/episode-consolidator';
import type { ProofMettaProposer } from '@senars/meta/index';
import { MetricsCollector } from '@senars/metrics';
import type { Formalizer } from '@senars/nl/formalizer';
import { createStandardOracleRegistry } from '@senars/oracles/oracle';
import { PROPOSAL_LOG_CAPACITY } from '@senars/proposal/lifecycle';
import { LMProposalProducer } from '@senars/proposal/lm-rule-producer';
import { QueryAPI, ReasoningTrace } from '@senars/query';
import type { RLFPLearner } from '@senars/rlfp';
import { loadBuiltinTable, RuleProcessor, type RuleTableStore } from '@senars/rules';
import { ProofStreamRing } from '@senars/rules/impls/recorder';
import type { CognitiveEvent } from '@senars/schemas/index';
import { ReasoningAboutReasoning } from '@senars/self';
import { createKernelRewind, type KernelRewind } from '@senars/state/checkpoint';
import { TaskManager } from '@senars/task';
import { rehydrateTask } from '@senars/task/record';
import { fromNarsese } from '@senars/terms';
import { ToolManager } from '@senars/tools';
import { DEFAULT_CONFIG, NarEventBus, type Task } from '@senars/types';
import { BoundedRing } from '@senars/util/collections';
import { currentIdCount, installIdSource, primeIdCount } from '@senars/util/id';
import { createLogger } from '@senars/util/logger';
import type { RandomSource } from '@senars/util/primitives';
import { ambientRng } from '@senars/util/random';
import { type NARConfig, resolveRng, rngBoundaryPort, validateNarConfig } from './config';
import { NARExecution } from './nar-execution';
import { NARIO } from './nar-io';
import { NARLM } from './nar-lm';
import { wireSystemOne } from './system-one-wiring';
import type { AutonomyNAR } from '@senars/autonomy/ports';
import type { NARFacadePort } from '@senars/facade/ports';
import type { RuleProcessorHost } from '@senars/rules/impls/processor-types';
import { createProposalProducer } from './nar-proposal-setup';

/** Bounded derivation-chain ring per AIKR (no I/O on the hot path). */
const DERIVATION_RING_CAP = 256;

/** Cycles between runtime gate-log flushes (CORE.19 C3.3) — the interval half. */
export const GATE_LOG_FLUSH_CYCLES = 50;

export abstract class NARBase extends BaseComponent {
  readonly id = 'nar';
  readonly memory: Memory;
  readonly taskManager: TaskManager;
  readonly query: QueryAPI;
  readonly traceAPI: ReasoningTrace;
  readonly tools: ToolManager;
  self?: ReasoningAboutReasoning;
  rlfp?: RLFPLearner;
  readonly cognitiveController: CognitiveController;
  /** TODO25 follow-on: bounded derivation-chain ring, fuel for SchemaInductor; Phase D live ProofStream source. */
  protected proofRing = new ProofStreamRing<readonly Task[]>(DERIVATION_RING_CAP);
  protected schemaInductor?: SchemaInductor;
  /** Phase B (REFACTOR.todo2): episodic consolidation process — created only when config opts in. */
  protected episodeConsolidator?: EpisodeConsolidator;
  /** Phase D (REFACTOR.todo2): bounded hard-negative mining bag — created only when config opts in. */
  protected miningBag?: MiningBag;
  protected sourceReputation?: import('@senars/kernel/source-reputation').SourceReputation;
  /** Effect-execution oracle registry (P5): egress kinds perform here post-commit. */
  readonly effectOracles = createStandardOracleRegistry();
  /** Phase E: ProofMettaProposer for learning MeTTa rules from proof stream. */
  protected proofMettaProposer?: ProofMettaProposer;
  /** Phase E: GovernanceResolver for self-improvement proposals (schema promotion, etc.). */
  protected governanceResolver?: GovernanceResolver;
  driveManager?: DriveManager;
  protected readonly systemEventBus: EventBus;
  /** Restores the process id source this NAR installed (TODO28 §7.3). */
  protected restoreIdSource?: () => void;

  readonly io: NARIO;
  protected execution: NARExecution;
  protected readonly lm: NARLM;
  protected readonly config: NARConfig;
  protected readonly processor: RuleProcessor;
  /**
   * The loaded rule table (TODO29.a §5.10). The processor dispatches from its
   * projection; this owns the artifact, so the rule set is a loaded, versioned
   * thing rather than a property of the import graph.
   */
  protected readonly ruleTable: RuleTableStore;
  /** The proposal seam this NAR's producers stage into (TODO29.a A1). */
  readonly proposals: LMProposalProducer;
  /** The seam's own bounded log — a proposal that never reached a gate has no gate log. */
  protected readonly proposalLog = new BoundedRing<CognitiveEvent>(PROPOSAL_LOG_CAPACITY);
  protected readonly _metricsCollector: MetricsCollector;
  protected readonly _lmService?: LMService;
  protected readonly _registry?: SeNARSRegistry;
  protected _lmInitialized = false;
  protected _toolsInitialized = false;
  protected _constitution: Task[] = [];
  /** TODO19 F2: per-instance kernel gates — isolated per NAR, injected or created. */
  readonly gates: GateRegistry;
  /** TODO29.a §5.7: the declared control budgets, over this NAR's own gate. */
  protected readonly controlBudgets: ControlBudgets;
  protected readonly budgetGate: KernelBudgetGate;

  // Extracted subsystems (M2)
  protected readonly systemOne: SystemOneRuntime;
  protected readonly games: GameManager;
  protected readonly persister: LogStoreStatePersister | undefined;
  /** Runtime durability topics over the unified log (CORE.19 C3.3/C4.3, S1.2); present only when persisting. */
  protected gateTopicState: GateTopicState | null = null;
  protected derivationTopicState: DerivationTopicState | null = null;
  protected topicLogStore: LogStore | null = null;
  /** Cycles since the last gate-log flush — the interval half of C3.3. */
  protected cyclesSinceGateFlush = 0;
  /** The kernel-owned autonomy loop (CORE.19 C5); present once started. */
  protected autonomy: AutonomyHeartbeat | null = null;
  /** The neuro-symbolic formalizer (CORE.19 C6); lazily bound to the LM at first use. */
  protected formalizer: Formalizer | null = null;
  /** Bounded rewind checkpoints (CORE.19 C2.3) — the graph a `rewind` can reach. */
  kernelRewind!: KernelRewind;
  protected readonly emitJudgmentResolved: ReturnType<typeof createTelemetryEmitter>;

  protected get facade(): NARFacadePort {
    return this as unknown as NARFacadePort;
  }
  protected get autonomyHost(): AutonomyNAR {
    return this as unknown as AutonomyNAR;
  }
  protected get processorHost(): RuleProcessorHost {
    return this as unknown as RuleProcessorHost;
  }

  /** The instance's randomness — the one stream memory bags, link layers and strategies draw from. */
  get rng(): RandomSource {
    return (this.config.rng ?? ambientRng) as RandomSource;
  }

  protected abstract initializeOptionalFeatures(): void;
  protected abstract createExecution(): NARExecution;
  protected abstract maybeConsolidateLearning(cycleCount: number, config: NARConfig): Promise<void>;
  abstract flushLogs(): Promise<number>;
  abstract getBeliefs(filter?: Record<string, unknown>): Task[];
  abstract getGoals(filter?: Record<string, unknown>): Task[];
  abstract getEventBus(): NarEventBus;
  abstract attentionReport(): { concepts: Array<{ term: string; priority: number }>; total: number };
  abstract setConstitutionNarsese(clauses: readonly string[]): void;
  abstract getSystemOneDispatcher(): CognitiveDispatcher | undefined;
  abstract getSystemOneManifold(): JudgmentManifold | undefined;
  abstract getSystemOneEmbeddingCache(): EmbeddingCache | undefined;
  constructor(config: NARConfig = DEFAULT_CONFIG) {
    const eventBus = config.eventBus ?? new NarEventBus();
    // OPT1: Enable batched emission for high-frequency derivation:accepted events
    eventBus.enableBatching('derivation:accepted', 50, 10);
    const logger = createLogger({ scope: 'NAR' });
    const metrics = new MetricsCollector();

    super({ logger, eventBus });

    // Normalize the injected RNG to one bare source: a stateful handle supplies
    // its `source` (and keeps its position for the C4.1 boundary), a bare function
    // passes through. Every subsystem below shares the one resolved stream.
    this.config = { ...validateNarConfig(config), rng: resolveRng(config.rng) };
    // Ids are minted deep in the gates, the task manager, the concept store and
    // the AikrShell bag, none of which receives a config — and some mint during
    // construction, before `initialize`. The source is installed for the NAR's
    // whole lifetime (constructor → dispose) so a seeded run fixes those ids too.
    if (this.config.ids) this.restoreIdSource ??= installIdSource(this.config.ids);
    this.gates = config.gateRegistry ?? createGateRegistry();
    this.budgetGate = this.gates.getBudgetGate() as KernelBudgetGate;
    this.controlBudgets = new ControlBudgets(this.budgetGate, config.controlBudgets);
    // A NAR always has a registry and a parameter graph: the registry has no
    // external dependencies, so "no strategy config" is not a state a NAR can be
    // in. Everything below reads from these two and nothing else decides.
    const registry = config.strategyRegistry ?? createDefaultRegistry({ rng: this.rng });
    const cognitiveParams = config.cognitiveParams ?? DEFAULT_COGNITIVE_PARAMETERS;
    // The `attention` slot is resolved by the controller, which owns every slot;
    // memory starts on the null model and is given the resolved one there.
    this.memory = new Memory({
      ...this.config,
      bag: resolveBagSlot(cognitiveParams.strategies.bag, this.rng, config.clock),
      embeddingGenerator: config.embeddingGenerator ?? resolveEmbeddingGenerator(),
    });
    this.ruleTable = loadBuiltinTable();
    this.processor = new RuleProcessor(undefined, this.ruleTable.index());
    this.processor.setConfig({
      memory: this.memory,
      host: this.processorHost,
      budgets: this.controlBudgets,
      recorderEnabled: true,
    });
    this.processor.setEventBus(eventBus);
    this.taskManager = new TaskManager(this.memory, { gateRegistry: this.gates });
    this.query = new QueryAPI(this.memory);
    this.traceAPI = new ReasoningTrace(this.memory);
    this.tools = new ToolManager({
      eventBus,
      feedbackObserver: config.feedbackObserver,
      rng: this.rng,
    });
    this._lmService = this.config.lmService;
    this._registry = this.config.providerRegistry;

    const optional = createOptionalSubsystems(this.config, this.rng);
    this.rlfp = optional.rlfp;
    this.episodeConsolidator = optional.episodeConsolidator;
    this.miningBag = optional.miningBag;
    this.proofMettaProposer = optional.proofMettaProposer;

    this.cognitiveController = new CognitiveController(
      registry,
      this.memory,
      this.processor,
      this.rlfp,
      cognitiveParams,
      config.adaptationInterval,
      this.controlBudgets
    );
    this.cognitiveController.onDerivation((chain) => this.recordDerivationChain(chain));

    // System One must initialize before gateRegistry.initialize: it supplies
    // the perception config, or the absence of one.
    const { systemOne, perceptionConfig } = wireSystemOne({
      config: this.config,
      lmService: this._lmService,
      onJudgmentResolved: (proposition, query) => this.emitJudgmentResolved(proposition, query),
      reputation: () => this.sourceReputation,
      budgetGate: this.budgetGate,
    });
    this.systemOne = systemOne;

    this.gates.initialize({
      initialBudget: createDefaultReasoningBudget(),
      initialAutonomyMode: this.config.initialAutonomyMode ?? 'observe-only',
      perceptionConfig,
    });
    // Phase E: reputation consulted lazily at admission/seeding time (C1 default-neutral).
    if (this.sourceReputation) this.gates.setReputation(this.sourceReputation);

    this.io = new NARIO(this.memory, this.taskManager, this.config, this.gates);
    this.io.setEventBus(eventBus);
    this.io.setCognitiveParams(cognitiveParams);
    this.io.setRLFP(this.rlfp);
    // One bus for the whole NAR. `eventBus` was the injection point and the
    // system bus a second instance, so an injected bus reached three subsystems
    // and no getter — and a bridge subscribing to both received every event
    // twice. Task and system events are distinct names on one fan-out.
    this.systemEventBus = eventBus;
    this.io.setSystemEventBus(this.systemEventBus);
    this.emitJudgmentResolved = createTelemetryEmitter(
      createNarTelemetrySinks(this.systemEventBus)
    );
    this.games = new GameManager(
      this.systemOne,
      this.rng,
      config.proposals,
      this.systemEventBus,
      this.proofMettaProposer,
      this.gates
    );
    this.driveManager = new DriveManager({
      input: (text, type, truth) => this.io.input(text, type, truth),
    });
    this.driveManager.setSystemEventBus(this.systemEventBus);
    // Production constitution source (TODO16 §1.9): config/genome clauses
    // register through the same refusal the `believe`/`goal` seam enforces.
    if (config.constitution?.length) this.setConstitutionNarsese(config.constitution);

    // Use LogStoreStatePersister when persistence is enabled and LogStore is provided
    if (this.config.persistState && this.config.logStore) {
      const rngPort = rngBoundaryPort(this.config.rng);
      this.persister = new LogStoreStatePersister(this.config.logStore, {
        config: this.config,
        memory: this.memory,
        processor: this.processor,
        driveManager: this.driveManager,
        attentionReport: () => this.attentionReport(),
        query: this.query,
        boundary: {
          getCycleCount: () => this.execution.getCycleCount(),
          setCycleCount: (count) => this.execution.setCycleCount(count),
          pendingTasks: () => this.taskManager.getPending(),
          restorePending: (records) => {
            let restored = 0;
            for (const record of records) {
              const task = rehydrateTask(record, record.type ?? 'belief');
              if (!task) continue;
              this.taskManager.addTask(task);
              restored++;
            }
            return restored;
          },
          idHighWater: () => currentIdCount(),
          primeIdHighWater: (count) => primeIdCount(count),
          rngState: rngPort.rngState,
          setRngState: rngPort.setRngState,
        },
      });
    }
    // D23 (TODO17b): ambiguity at ingress stimulates curiosity (A4 closure).
    this.gates.getPerceptionGate().setDriveManager(this.driveManager);
    // TODO29.a A1: the cycle's only route to a provider. The seam holds this
    // NAR's gates — not the process global — and the processor stages work into
    // it rather than awaiting a rule, so `propose` cannot open inside `reason`.
    // A3: a proposal that reads a term memory no longer holds is rejected at the
    // boundary rather than salvaged — so the seam resolves against the store.
    this.proposals = createProposalProducer({
      memory: this.memory,
      processor: this.processor,
      gates: this.gates,
      budgetGate: this.budgetGate,
      ruleTable: this.ruleTable,
      cognitiveParams,
      sourceReputation: () => this.sourceReputation,
      resolves: (narsese) => this.resolves(narsese),
      record: (event) => this.recordProposal(event),
      effectOracles: this.effectOracles,
    });
    this.processor.setModelRuleWorkSink(this.proposals);
    this.execution = this.createExecution();
    this.kernelRewind = createKernelRewind(
      this.memory,
      this.taskManager,
      this.execution,
      this.config.checkpointInterval
    );
    this.lm = new NARLM(
      this.memory,
      this._registry,
      this.config.lmService,
      this.config.enableBidirectionalFeedback,
      this.config.enableProactiveEnrichment,
      {
        getDispatcher: () => this.getSystemOneDispatcher(),
        getManifold: () => this.getSystemOneManifold(),
        getEmbeddingCache: () => this.getSystemOneEmbeddingCache(),
      },
      this.gates
    );
    this._metricsCollector = metrics;

    this.initializeOptionalFeatures();
  }

  /** Record one derivation chain (bounded ring; called from the CognitiveController sink). */
  protected recordDerivationChain(chain: readonly Task[]): void {
    const copy = [...chain];
    this.proofRing.push(copy);
    // Phase C (REFACTOR.todo1): continuous SchemaInductor admission (AIKR-bounded).
    if (this.schemaInductor) this.schemaInductor.onDerivation(copy);
  }
  /**
   * Whether a term a proposal read is still resident. A reference that no longer
   * resolves is a rejection at the boundary, not a partially-applied proposal —
   * salvaging what still resolves would land a claim whose evidence is gone.
   */
  private resolves(narsese: string): boolean {
    const term = fromNarsese(narsese);
    return term != null && this.memory.getConcept(term) !== undefined;
  }

  /**
   * Append a seam event to the proposing origin's own bounded log. Kept off the
   * kernel's rings deliberately: a proposal that never reached a gate did not
   * pass one, and recording it in a gate's log would say otherwise.
   */
  private recordProposal(event: CognitiveEvent): void {
    this.proposalLog.push(event);
  }
}
