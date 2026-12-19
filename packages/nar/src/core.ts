import { BaseComponent } from '@senars/agent/Lifecycle';
import {
  type AutonomyConfig,
  type AutonomyHeartbeat,
  type AutonomyTickReport,
  createAutonomyHeartbeat,
  resolveAutonomyConfig,
} from '@senars/autonomy/index';
import { resolveBagSlot } from '@senars/bag/registration';
import { CognitiveController, createDefaultRegistry } from '@senars/cognitive';
import type { CognitiveParameters } from '@senars/config/cognitive-parameters';
import { DEFAULT_COGNITIVE_PARAMETERS } from '@senars/config/cognitive-parameters';
import type { ParameterLedger } from '@senars/config/parameter-ledger';
import { cachePath } from '@senars/config/paths';
import { createBootstrapTasks, DriveManager } from '@senars/drives';
import { isRetryableError } from '@senars/errors';
import { errMsg } from '@senars/errors/error';
import { SenarsError } from '@senars/errors/senars-error';
import type { EventBus } from '@senars/events';
import { type GameAttachOptions, GameManager } from '@senars/facade/games';
import {
  askNaturalLanguage,
  askWithDerivation,
  consolidateLearning,
  contradicts,
  deonticallyOpposes,
  explainConflict,
  explainDerivation,
  findContradictions,
  formalize,
  getFormalizer,
  getModelWithFallback,
  initializeLMRules,
  initializeTools,
  injectBootstrapGoals,
  perceive,
} from '@senars/facade/index';
import { createOptionalSubsystems } from '@senars/facade/optional-subsystems';
import type { SystemOneRuntime } from '@senars/facade/system-one';
import type { FocusBag } from '@senars/focus/FocusBag';
import type { GameFocus, GameFocusOptions, ReflexBindable } from '@senars/focus/GameFocus';
import type { ConversationGame } from '@senars/game/impls/ConversationGame';
import type { SelfMetaGameImpl } from '@senars/game/impls/SelfMetaGame';
import { createGateRegistry, type GateRegistry } from '@senars/governance/gates/GateRegistry';
import {
  createDefaultReasoningBudget,
  type KernelBudgetGate,
} from '@senars/governance/gates/KernelBudgetGate';
import type { SelfMetaGameEvidence } from '@senars/governance/pipeline';
import { GovernanceResolver } from '@senars/governance/pipeline';
import { ControlBudgets } from '@senars/kernel/control-budgets';
import { driveCycles } from '@senars/kernel/cycle-driver';
import { PUBLIC_SOURCE_TRUST, SHADOW_EVIDENCE_TRUST } from '@senars/kernel/stamp';
import { SchemaInductor } from '@senars/learning/schema-induction';
import type { LMService, SeNARSRegistry } from '@senars/lm';
import { LMRules, ShadowValidator } from '@senars/lm';
import { resolveEmbeddingGenerator } from '@senars/lm/embedding-runtime';
import type { EmbeddingCache } from '@senars/lm/system-one/embedding-cache';
import type { MiningBag } from '@senars/lm/system-one/hard-negatives';
import { createSystemOneLMRuleAdapter } from '@senars/lm/system-one/rule-adapter';
import { createNarTelemetrySinks, createTelemetryEmitter } from '@senars/lm/system-one/telemetry';
import type { TraceGradeInput, TraceGradeResult } from '@senars/lm/system-one/trace-grader';
import type { CognitiveDispatcher, JudgmentManifold } from '@senars/lm/system-one/types';
import { LogStoreStatePersister } from '@senars/log/StatePersister';
import type { LogStore } from '@senars/log/store';
import {
  createDerivationTopicState,
  createGateTopicState,
  type DerivationTopicState,
  flushDerivationFires,
  flushDerivationRecords,
  flushGateEvents,
  type GateTopicState,
  readGateEvents,
  replayDerivationFires,
  replayDerivationRecords,
  replayGateEvents,
} from '@senars/log/topics';
import type { Concept } from '@senars/memory';
import { Memory } from '@senars/memory';
import type { EmbeddingGenerator } from '@senars/memory/embedding';
import type { EpisodeConsolidator } from '@senars/memory/episode-consolidator';
import type { ProofMettaProposer } from '@senars/meta/index';
import { MetricsCollector, updateCognitiveStateMetrics } from '@senars/metrics';
import type { ConflictExplanation, Explanation } from '@senars/nl/explanation';
import type {
  Formalizer,
  PerceivedAdmission,
  PerceivedInterpretation,
} from '@senars/nl/formalizer';
import type { NLContext } from '@senars/nl/understanding';
import {
  createStandardOracleRegistry,
  ORACLE_OPERATIONS,
  type OracleOperation,
} from '@senars/oracles/oracle';
import { PROPOSAL_LOG_CAPACITY } from '@senars/proposal/lifecycle';
import { LMProposalProducer } from '@senars/proposal/lm-rule-producer';
import { type Answer, QueryAPI, ReasoningTrace } from '@senars/query';
import type { Reflex } from '@senars/reflex/Reflex';
import type { RLFPLearner } from '@senars/rlfp';
import { loadBuiltinTable, RuleProcessor, type RuleTableStore } from '@senars/rules';
import { ProofStreamRing } from '@senars/rules/impls/recorder';
import { VERIFIER_TRUTH_TABLE } from '@senars/rules/verifier-truth-table';
import type {
  CognitiveEvent,
  DerivationRecord,
  DerivationStep,
  KernelControlState,
  ReasoningBudget,
  TaskAdmittedEvent,
} from '@senars/schemas/index';
import { ReasoningAboutReasoning } from '@senars/self';
import { createKernelRewind, type KernelRewind, type RewindReport } from '@senars/state/checkpoint';
import { StreamReasoner } from '@senars/stream/reasoner';
import { TaskManager } from '@senars/task';
import { rehydrateTask } from '@senars/task/record';
import type { Term, Truth as TruthType } from '@senars/terms';
import {
  fromNarsese,
  getSubject,
  Truth,
  termParser,
  termsEqual,
} from '@senars/terms';
import type { BeliefTruth } from '@senars/terms/truth';
import type { Tool, ToolResult } from '@senars/tools';
import { discoverTools, ToolManager } from '@senars/tools';
import {
  ConfigurationError,
  createTask,
  DEFAULT_CONFIG,
  NarEventBus,
  NEUTRAL_BUDGET,
  type Task,
  type TaskType,
} from '@senars/types';
import type { Episode } from '@senars/types/episodic-memory';
import { BoundedRing, selectTopN } from '@senars/util/collections';
import { currentIdCount, installIdSource, primeIdCount } from '@senars/util/id';
import { createLogger } from '@senars/util/logger';
import type { RandomSource } from '@senars/util/primitives';
import { ambientRng } from '@senars/util/random';
import { type NARConfig, resolveRng, rngBoundaryPort, validateNarConfig } from './config';
import { NARExecution } from './nar-execution';
import { NARIO } from './nar-io';
import { NARLM } from './nar-lm';
import { wireSystemOne } from './system-one-wiring';

/** Bounded derivation-chain ring per AIKR (no I/O on the hot path). */
const DERIVATION_RING_CAP = 256;

/** Cycles between runtime gate-log flushes (CORE.19 C3.3) — the interval half. */
const GATE_LOG_FLUSH_CYCLES = 50;

export { NarEventBus } from '@senars/types/events';
export type {
  NARConfig,
  RLFPConfig,
  SystemOneConfig,
  SystemOneFileConfig,
  SystemOneRuntimeConfig,
} from './config';

export class NAR extends BaseComponent {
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
  #proofRing = new ProofStreamRing<readonly Task[]>(DERIVATION_RING_CAP);
  #schemaInductor?: SchemaInductor;
  /** Phase B (REFACTOR.todo2): episodic consolidation process — created only when config opts in. */
  #episodeConsolidator?: EpisodeConsolidator;
  /** Phase D (REFACTOR.todo2): bounded hard-negative mining bag — created only when config opts in. */
  #miningBag?: MiningBag;
  #sourceReputation?: import('@senars/kernel/source-reputation').SourceReputation;
  /** Effect-execution oracle registry (P5): egress kinds perform here post-commit. */
  readonly #effectOracles = createStandardOracleRegistry();
  /** Phase E: ProofMettaProposer for learning MeTTa rules from proof stream. */
  #proofMettaProposer?: ProofMettaProposer;
  /** Phase E: GovernanceResolver for self-improvement proposals (schema promotion, etc.). */
  #governanceResolver?: GovernanceResolver;
  driveManager?: DriveManager;
  private readonly systemEventBus: EventBus;
  /** Restores the process id source this NAR installed (TODO28 §7.3). */
  #restoreIdSource?: () => void;

  readonly io: NARIO;
  private execution: NARExecution;
  private readonly lm: NARLM;
  private readonly config: NARConfig;
  private readonly processor: RuleProcessor;
  /**
   * The loaded rule table (TODO29.a §5.10). The processor dispatches from its
   * projection; this owns the artifact, so the rule set is a loaded, versioned
   * thing rather than a property of the import graph.
   */
  private readonly ruleTable: RuleTableStore;
  /** The proposal seam this NAR's producers stage into (TODO29.a A1). */
  readonly proposals: LMProposalProducer;
  /** The seam's own bounded log — a proposal that never reached a gate has no gate log. */
  private readonly proposalLog = new BoundedRing<CognitiveEvent>(PROPOSAL_LOG_CAPACITY);
  private readonly _metricsCollector: MetricsCollector;
  private readonly _lmService?: LMService;
  private readonly _registry?: SeNARSRegistry;
  private _lmInitialized = false;
  private _toolsInitialized = false;
  private _constitution: Task[] = [];
  /** TODO19 F2: per-instance kernel gates — isolated per NAR, injected or created. */
  readonly gates: GateRegistry;
  /** TODO29.a §5.7: the declared control budgets, over this NAR's own gate. */
  private readonly controlBudgets: ControlBudgets;
  private readonly budgetGate: KernelBudgetGate;

  // Extracted subsystems (M2)
  private readonly systemOne: SystemOneRuntime;
  private readonly games: GameManager;
  private readonly persister: LogStoreStatePersister | undefined;
  /** Runtime durability topics over the unified log (CORE.19 C3.3/C4.3, S1.2); present only when persisting. */
  #gateTopicState: GateTopicState | null = null;
  #derivationTopicState: DerivationTopicState | null = null;
  #topicLogStore: LogStore | null = null;
  /** Cycles since the last gate-log flush — the interval half of C3.3. */
  #cyclesSinceGateFlush = 0;
  /** The kernel-owned autonomy loop (CORE.19 C5); present once started. */
  #autonomy: AutonomyHeartbeat | null = null;
  /** The neuro-symbolic formalizer (CORE.19 C6); lazily bound to the LM at first use. */
  #formalizer: Formalizer | null = null;
  /** Bounded rewind checkpoints (CORE.19 C2.3) — the graph a `rewind` can reach. */
  #rewind!: KernelRewind;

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
    if (this.config.ids) this.#restoreIdSource ??= installIdSource(this.config.ids);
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
      host: this,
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
    this.#episodeConsolidator = optional.episodeConsolidator;
    this.#miningBag = optional.miningBag;
    this.#proofMettaProposer = optional.proofMettaProposer;

    this.cognitiveController = new CognitiveController(
      registry,
      this.memory,
      this.processor,
      this.rlfp,
      cognitiveParams,
      config.adaptationInterval,
      this.controlBudgets
    );
    this.cognitiveController.onDerivation((chain) => this.#recordDerivationChain(chain));

    // System One must initialize before gateRegistry.initialize: it supplies
    // the perception config, or the absence of one.
    const { systemOne, perceptionConfig } = wireSystemOne({
      config: this.config,
      lmService: this._lmService,
      onJudgmentResolved: (proposition, query) => this.emitJudgmentResolved(proposition, query),
      reputation: () => this.#sourceReputation,
      budgetGate: this.budgetGate,
    });
    this.systemOne = systemOne;

    this.gates.initialize({
      initialBudget: createDefaultReasoningBudget(),
      initialAutonomyMode: this.config.initialAutonomyMode ?? 'observe-only',
      perceptionConfig,
    });
    // Phase E: reputation consulted lazily at admission/seeding time (C1 default-neutral).
    if (this.#sourceReputation) this.gates.setReputation(this.#sourceReputation);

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
      this.#proofMettaProposer,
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
    const shadowValidator = new ShadowValidator();
    this.proposals = new LMProposalProducer(
      new StreamReasoner({ gates: this.gates, backendTimeoutMs: cognitiveParams.lm.callTimeoutMs }),
      this.processor,
      {
        resolves: (narsese) => this.resolves(narsese),
        record: (event) => this.recordProposal(event),
        // S2c production binding: stage-2 budget quote/reserve through the
        // NAR's budget gate; stage-3 trust floor bound over adapted task
        // stamps plus shadow receipts (S4.2 tier). Content candidates run
        // the shadow validator against current beliefs; rule candidates
        // must name a verifier-table truth function (params-only
        // recomputation coverage). A failing shadow verdict mints no
        // receipt, so floors requiring `shadow` evidence stay fail-closed.
        budgetPort: this.budgetGate,
        // Stage-5 production binding (TODO16 §1.7/P7): source standing is
        // the attached source-reputation multiplier (default-neutral 1
        // when no track record/reputation port is attached — the same
        // convention SourceReputation uses for unknown sources). Policy
        // programs resolve from the declared registry by default.
        standingOf: (source) => this.#sourceReputation?.multiplier(source) ?? 1,
        // Effect execution (P5/§1.3): every oracle-operation egress kind
        // performs through the registry post-commit — producers submit,
        // only the executor performs. Outcomes feed source standing:
        // done ⇒ confirmed, dead-letter ⇒ contradicted.
        effectHandlers: Object.fromEntries(
          ORACLE_OPERATIONS.map((op) => [
            op,
            async (effect, proposal) => {
              const payload = proposal.payload as
                | { term?: unknown; ruleId?: unknown; name?: unknown }
                | undefined;
              const input =
                typeof payload?.term === 'string'
                  ? payload.term
                  : String(payload?.ruleId ?? payload?.name ?? '');
              const out = await this.#effectOracles.call(op as OracleOperation, {
                operation: op as OracleOperation,
                args: [input],
              });
              return {
                effectId: effect.id,
                ok: out.meta.error === undefined,
                detail: out.meta.error,
              };
            },
          ])
        ),
        effectIsRetryable: isRetryableError,
        onEffectOutcome: (outcome, proposal) => {
          this.#sourceReputation?.record(
            (proposal as { source?: string }).source ?? 'self',
            outcome.ok ? 'confirmed' : 'contradicted'
          );
        },
        trustTable: { ...PUBLIC_SOURCE_TRUST, shadow: SHADOW_EVIDENCE_TRUST },
        shadowValidate: (candidate) => {
          try {
            if (candidate.kind === 'rule') {
              const fn = candidate.proposal.payload.truthFn;
              return (
                fn in VERIFIER_TRUTH_TABLE.BINARY_TRUTH || fn in VERIFIER_TRUTH_TABLE.UNARY_TRUTH
              );
            }
            const term = termParser.parse(candidate.term);
            const beliefs = this.memory.listConcepts().flatMap((c) => c.getBeliefs());
            return shadowValidator.validate(
              {
                term,
                truth: candidate.truth
                  ? Truth.create(candidate.truth.f, candidate.truth.c)
                  : undefined,
              },
              beliefs
            ).valid;
          } catch {
            return false; // an unavailable shadow check mints no receipt (fail-closed)
          }
        },
        // A10: a rule proposal that clears the lifecycle becomes a table entry at
        // the revision the committing event stated. The table rebuilds the
        // processor's index, so dispatch and the artifact cannot disagree.
        admitRule: {
          admit: (declaration, admitted) =>
            this.ruleTable.admit(declaration, admitted.revision, admitted.baseRevision, {
              proposalId: admitted.proposalId,
            }),
        },
      }
    );
    this.processor.setModelRuleWorkSink(this.proposals);
    this.execution = new NARExecution({
      memory: this.memory,
      taskManager: this.taskManager,
      config: this.config,
      rlfp: this.rlfp,
      policyOptimizer: this.rlfp?.policyOptimizerPublic,
      cognitiveController: this.cognitiveController,
      driveManager: this.driveManager,
      systemEventBus: this.systemEventBus,
      self: this.self,
      toolGoalExecutor: async (goalTerm: Term) => this.tools.executeToolGoal(goalTerm),
      gates: this.gates,
      budgets: this.controlBudgets,
      proposals: this.proposals,
      cycleTrace: config.cycleTrace,
      onCycleEnd: async (cycleCount: number, config: NARConfig) => {
        await this.maybeConsolidateLearning(cycleCount, config);
        if (++this.#cyclesSinceGateFlush >= GATE_LOG_FLUSH_CYCLES) {
          this.#cyclesSinceGateFlush = 0;
          await this.flushLogs();
        }
        this.#rewind.maybeCapture(cycleCount);

        // Update cognitive state metrics for Prometheus /metrics endpoint (O1)
        try {
          const beliefCount = this.getBeliefs().length;
          const goalCount = this.getGoals().length;
          const driveStates = this.driveManager?.getAllStates() ?? [];
          const drives: Record<string, number> = {};
          for (const ds of driveStates) {
            drives[ds.spec.id] = ds.currentIntensity;
          }
          const focusBag = this.games.getFocusBag();
          const focusWeights: Record<string, number> = {};
          for (const [focusId, weight] of focusBag.getFocusWeights()) {
            focusWeights[focusId] = weight;
          }
          const activeTasks: Record<string, number> = {};
          for (const focus of focusBag.all()) {
            activeTasks[focus.id] = focus.tasks.size;
          }
          updateCognitiveStateMetrics({
            beliefCount,
            goalCount,
            drives,
            focusWeights,
            activeCycles: cycleCount,
            activeTasks,
          });
        } catch {
          // Silent failure for metrics - never throw from observability
        }
      },
    });
    this.#rewind = createKernelRewind(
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

  override async initialize(): Promise<void> {
    await super.initialize();
    this.logger?.info('NAR initialized');
  }

  override async start(): Promise<void> {
    if (!this.isInitialized()) {
      await this.initialize();
    }
    await super.start();
    this.processor.getRecorder().setClock(() => this.config.clock?.() ?? Date.now());
    if (this.config.persistState && !this.#topicLogStore) {
      if (!this.config.logStore) {
        throw new SenarsError(
          'persistState requires logStore to be configured',
          'CONFIGURATION_ERROR'
        );
      }
      // Open the logStore before using it
      await this.config.logStore.open();
      this.#topicLogStore = this.config.logStore;
      this.#gateTopicState = createGateTopicState();
      this.#derivationTopicState = createDerivationTopicState();
    }
    if (this.persister) {
      const restored = await this.persister.load();
      if (restored && this.#topicLogStore && this.#gateTopicState && this.#derivationTopicState) {
        await replayGateEvents(this.#topicLogStore, this.gates, this.#gateTopicState);
        await replayDerivationFires(
          this.#topicLogStore,
          this.processor.getRecorder(),
          this.#derivationTopicState
        );
        await replayDerivationRecords(this.#topicLogStore, this.processor.getRecorder());
        this.systemEventBus.emit('restore:state', {
          cycleCount: restored.cycleCount,
          concepts: restored.conceptsRestored,
          pendingTasks: restored.pendingRestored,
        });
      }
    }
    this.self?.start();
    this.lm.getEnricher()?.start();
    this.#autonomy = createAutonomyHeartbeat(this);
    this.#autonomy.start();
    await this.injectBootstrapGoals();
    this.logger?.info('NAR started');
  }

  override async stop(): Promise<void> {
    this.self?.stop();
    this.stopLM();
    this.#autonomy?.stop();
    await this.flushLogs();
    if (this.persister) {
      await this.persister.save();
    }
    await super.stop();
    this.logger?.info('NAR stopped');
  }

  override async dispose(): Promise<void> {
    this.self?.shutdown();
    this.stopLM();
    this.#autonomy?.stop();
    this.#autonomy = null;
    this.#gateTopicState = null;
    this.#derivationTopicState = null;
    this.#topicLogStore = null;
    this.#restoreIdSource?.();
    this.#restoreIdSource = undefined;
    // Flush any pending batched events (OPT1)
    this.systemEventBus.flushAllBatches();
    await super.dispose();
    this.logger?.info('NAR disposed');
  }

  /**
   * Write the kernel rings — gate decisions and rule fires — to the runtime
   * ledger, if one is configured (CORE.19 C3.3/C4.3). Called every
   * {@link GATE_LOG_FLUSH_CYCLES} cycles and on shutdown; returns how many
   * entries were newly persisted, so a caller can assert it.
   */
  async flushLogs(): Promise<number> {
    if (!this.#topicLogStore || !this.#gateTopicState || !this.#derivationTopicState) return 0;
    const recorder = this.processor.getRecorder();
    return (
      (await flushGateEvents(this.#topicLogStore, this.gates, this.#gateTopicState)) +
      (await flushDerivationFires(this.#topicLogStore, recorder, this.#derivationTopicState)) +
      (await flushDerivationRecords(this.#topicLogStore, recorder, this.#derivationTopicState))
    );
  }

  /** Persisted gate events from the unified log, when persisting — for a reader (C4's replay input). */
  async readGateEvents(limit?: number) {
    return this.#topicLogStore ? readGateEvents(this.#topicLogStore, limit) : [];
  }

  /** Get current lifecycle state */
  getState(): string {
    return this.state;
  }

  /** Get the system event bus */
  getSystemEventBus(): NarEventBus {
    return this.systemEventBus;
  }

  async input(
    input: string | Term,
    type: TaskType = 'belief',
    truth?: TruthType,
    correlationId?: string
  ): Promise<void> {
    return this.io.input(input, type, truth, correlationId);
  }

  async believe(input: string | Term, truth?: TruthType, correlationId?: string): Promise<void> {
    if (this.constitutionRefuses(input)) return;
    return this.io.believe(input, truth, correlationId);
  }

  async goal(input: string | Term, truth?: TruthType, correlationId?: string): Promise<void> {
    if (this.constitutionRefuses(input)) return;
    return this.io.goal(input, truth, correlationId);
  }

  /** Registered constitution clauses refuse violating beliefs/goals at admission. */
  private constitutionRefuses(input: string | Term): boolean {
    if (this._constitution.length === 0) return false;
    const term = typeof input === 'string' ? termParser.parseWithTruth(input).term : input;
    if (!term || !this.violatesConstitution(term)) return false;
    this.systemEventBus.emit('constitution:violation', { term: term.toString() });
    return true;
  }

  /**
   * Term-level constitution refusal (TODO16 §1.9): the one predicate every
   * seam shares — `believe`/`goal` admission, the rule processor's
   * conclusions, and the perceive store half.
   */
  violatesConstitution(term: Term): boolean {
    return this._constitution.some(
      (c) => contradicts(term, c.term) || deonticallyOpposes(term, c.term)
    );
  }

  async question(input: string | Term, correlationId?: string): Promise<void> {
    return this.io.question(input, correlationId);
  }

  /**
   * Retract a concept (Flow C): remove it from memory and announce the removal
   * on the bus so the graph follows. The reason names the cause — a user
   * retraction, not forgetting — so the event stream tells the truth about why
   * a concept left the store. Returns `false` when there was nothing to remove,
   * which is how a caller learns a retract did not happen rather than assuming it.
   */
  retract(input: string | Term): boolean {
    const term = typeof input === 'string' ? fromNarsese(input) : input;
    if (!term || !this.memory.removeConcept(term)) return false;
    this.getEventBus().emit('concept:removed', { term, reason: 'retracted' });
    return true;
  }

  async run(steps = 1, signal?: AbortSignal, correlationId?: string): Promise<number> {
    return this.execution.run(steps, signal, correlationId);
  }

  /**
   * The kernel-owned driver loop (CORE.19 C2.1): advance up to `cycles` times,
   * stopping on abort, refusing while an autonomous mode owns the clock so an
   * external loop cannot race the heartbeat (C5.2).
   */
  runCycles = (cycles: number, signal?: AbortSignal): Promise<number> =>
    driveCycles(this.run.bind(this), cycles, this.getAutonomyConfig(), signal);

  /**
   * Advance exactly one cycle through the kernel control plane (CORE.19
   * M0.1/C2.1). Distinct from `run(1)` only in the control state it reports:
   * a step says so on `cycle:state`, a run does not.
   */
  async step(signal?: AbortSignal, correlationId?: string): Promise<number> {
    return this.execution.step(signal, correlationId);
  }

  /** Stop the kernel advancing on `run` (CORE.19 C2.1). */
  pause(): void {
    this.execution.pause();
  }

  /** Resume a paused kernel. */
  resume(): void {
    this.execution.resume();
  }

  getControlState(): KernelControlState {
    return this.execution.getControlState();
  }

  /**
   * Run one autonomy tick: step the kernel and evaluate the enabled policies
   * (CORE.19 C5.1). `null` when the loop is not wired (autonomy never started).
   */
  async autonomyTick(): Promise<AutonomyTickReport | null> {
    return this.#autonomy ? this.#autonomy.tick() : null;
  }

  /** Start the interval-driven loop — a no-op unless mode is `continuous` (CORE.19 C5.2). */
  startAutonomy(): void {
    this.#autonomy?.start();
  }

  stopAutonomy(): void {
    this.#autonomy?.stop();
  }

  /** The resolved autonomy configuration, whether or not the loop is running. */
  getAutonomyConfig(): AutonomyConfig {
    return this.#autonomy?.config ?? resolveAutonomyConfig(this.config.autonomy);
  }

  /** Whether the autonomy loop is enabled — the honest `capabilities().autonomyLoop` (C5.7). */
  isAutonomyEnabled(): boolean {
    return this.getAutonomyConfig().enabled;
  }

  /** Recent inference-rule fires, oldest first (CORE.19 M0.3/C3.1). */
  getRuleFires(limit?: number): readonly DerivationStep[] {
    return this.processor.getRecorder().fires(limit);
  }

  /** The rule fires recorded in one kernel cycle. */
  getRuleFiresByCycle(cycle: number): readonly DerivationStep[] {
    return this.processor.getRecorder().firesByCycle(cycle);
  }

  /** The rule fires whose conclusion is `term` — the concept-indexed fire view (CORE.19 C3.2). */
  getRuleFiresByConclusion(term: string): readonly DerivationStep[] {
    return this.processor.getRecorder().firesByConclusion(term);
  }

  /** The one fire with this id, or `undefined` — the id a `derivation.accepted` carries. */
  getRuleFireById(stepId: string): DerivationStep | undefined {
    return this.processor.getRecorder().fireById(stepId);
  }

  /** The run's stimulus correlation, if the caller declared one (CORE.19 C3.1). */
  getCorrelationId(): string | undefined {
    return this.execution.getCorrelationId();
  }

  async *runStream(
    steps = 1,
    maxResults = 100,
    signal?: AbortSignal,
    correlationId?: string
  ): AsyncGenerator<Task> {
    yield* this.execution.runStream(steps, maxResults, signal, correlationId);
  }

  getConcept(term: Term): Concept | undefined {
    return this.memory.getConcept(term);
  }

  listConcepts(): Concept[] {
    return this.memory.listConcepts();
  }

  clearMemory(): void {
    this.memory.clear();
  }

  getStatistics() {
    return this.memory.getStatistics();
  }

  getConfig(): NARConfig {
    return { ...this.config };
  }

  setConfig(updates: Partial<NARConfig>): void {
    Object.assign(this.config, updates);
    this.memory.setConfig(updates);
  }

  /**
   * Raise or lower the kernel's cycle ceiling (CORE.19 C2.4). A single scalar
   * because that is what `reasoning.adjust-budget` carries; the other budget
   * dimensions keep their declared ceilings and consumption is left untouched.
   */
  adjustCycleBudget(maxCycles: number): void {
    this.budgetGate.setBudget({ ...this.budgetGate.getBudget(), maxCycles });
  }

  /**
   * The kernel's own budget — the one every charge is accounted against, not the
   * registry's (CORE.19 C2.4). Read-only: `adjustCycleBudget` is the one writer.
   */
  getBudget(): Readonly<ReasoningBudget> {
    return this.budgetGate.getBudget();
  }

  getLMClient(): LMService | undefined {
    return this._lmService;
  }

  getProviderRegistry(): SeNARSRegistry | undefined {
    return this._registry;
  }

  getSelfAnalyzer(): ReasoningAboutReasoning | undefined {
    return this.self;
  }

  getRLFP(): RLFPLearner | undefined {
    return this.rlfp;
  }

  getProcessor(): RuleProcessor {
    return this.processor;
  }

  getPerceptionGate(): import('@senars/governance/gates/KernelPerceptionGate').KernelPerceptionGate {
    return this.gates.getPerceptionGate() as import('@senars/governance/gates/KernelPerceptionGate').KernelPerceptionGate;
  }

  getExecution(): NARExecution {
    return this.execution;
  }

  getCycleCount(): number {
    return this.execution.getCycleCount();
  }

  /**
   * Rewind the kernel toward an earlier cycle (CORE.19 C2.3). Declared-partial:
   * restores the newest checkpoint at or before `cycleCount - cycles` — the graph
   * and the boundary fields — and reports the state deliberately not restored
   * (RNG, the rings, the append-only log). Never implies a full restore.
   */
  async rewind(cycles = 1): Promise<RewindReport> {
    const report = await this.#rewind.rewind(cycles);
    this.systemEventBus.emit('cycle:rewound', report);
    return report;
  }

  /** Capture the pre-pass consolidation checkpoint the loop can recover from (CORE.19 C5.5). */
  checkpointConsolidation(cycle: number): void {
    this.#rewind.captureConsolidation(cycle);
  }

  /** Undo the last consolidation pass by restoring its pre-pass checkpoint (CORE.19 C5.5). */
  recoverConsolidation(): Promise<RewindReport | null> {
    return this.#rewind.recover();
  }

  /** The instance's randomness — the one stream memory bags, link layers and strategies draw from. */
  get rng(): RandomSource {
    return (this.config.rng ?? ambientRng) as RandomSource;
  }

  getController(): CognitiveController | undefined {
    return this.cognitiveController;
  }

  /** Record one derivation chain (bounded ring; called from the CognitiveController sink). */
  #recordDerivationChain(chain: readonly Task[]): void {
    const copy = [...chain];
    this.#proofRing.push(copy);
    // Phase C (REFACTOR.todo1): continuous SchemaInductor admission (AIKR-bounded).
    if (this.#schemaInductor) this.#schemaInductor.onDerivation(copy);
  }

  /** Lazily-owned SchemaInductor (Phase C); undefined without an LM service. */
  getSchemaInductor(): import('@senars/learning/schema-induction').SchemaInductor | undefined {
    if (!this.#schemaInductor && this._lmService) {
      this.#schemaInductor = new SchemaInductor(this.memory, this._lmService, {
        rng: this.rng,
      });
    }
    return this.#schemaInductor;
  }

  /** Latest derivation chains (bounded ring) — SchemaInductor fuel (TODO25). */
  getDerivationChains(limit = 64): readonly (readonly Task[])[] {
    return this.#proofRing.snapshot(limit);
  }

  /** Phase D (REFACTOR.todo1): live ProofStream over the bounded derivation ring. */
  getProofStream(signal?: AbortSignal): AsyncIterable<readonly Task[]> {
    return this.#proofRing.stream(signal);
  }

  /** Phase B (REFACTOR.todo1): wire the shared parameter ledger into every writer NAR owns. */
  setParameterLedger(ledger: ParameterLedger): void {
    this.rlfp?.attachLedger(ledger);
    this.games.getSelfMetaGame().attachParameterLedger(ledger, 'self-meta-game');
  }

  /** Phase E (REFACTOR.todo1): attach the source-reputation track record (trust ceiling). */
  setSourceReputation(
    reputation: import('@senars/kernel/source-reputation').SourceReputation
  ): void {
    this.#sourceReputation = reputation;
    this.gates.setReputation(reputation);
  }

  getSourceReputation(): import('@senars/kernel/source-reputation').SourceReputation | undefined {
    return this.#sourceReputation;
  }

  /** Phase E: ProofMettaProposer for learning MeTTa rules from proof stream. */
  getProofMettaProposer(): ProofMettaProposer | undefined {
    return this.#proofMettaProposer;
  }

  /** Phase E: GovernanceResolver for self-improvement proposals (schema promotion, etc.). */
  getGovernanceResolver(): GovernanceResolver {
    if (!this.#governanceResolver) {
      const metaGame = this.games.getSelfMetaGame();
      this.#governanceResolver = new GovernanceResolver(metaGame);
    }
    return this.#governanceResolver;
  }

  getDriveManager(): DriveManager | undefined {
    return this.driveManager;
  }

  getEventBus(): NarEventBus {
    return this.systemEventBus;
  }

  /** Get System One dispatcher (for proposeAndJudge, judge, synthesize). */
  getSystemOneDispatcher(): CognitiveDispatcher | undefined {
    return this.systemOne.dispatcher;
  }

  /** Get System One manifold (for direct judgment access). */
  getSystemOneManifold(): JudgmentManifold | undefined {
    return this.systemOne.manifold;
  }

  /** Get System One embedding cache (for zero-copy embeddings). */
  getSystemOneEmbeddingCache(): EmbeddingCache | undefined {
    return this.systemOne.embeddingCache;
  }

  /** Phase E: Get JudgmentPipeline for comprehensive manifold evaluation (ADR-008). */
  getSystemOneJudgmentPipeline():
    | import('@senars/lm/system-one/judgment-pipeline').JudgmentPipeline
    | undefined {
    return this.systemOne.judgmentPipeline;
  }

  /** Get the unified decision facade (TODO23): decide/choose with provenance. */
  getSystemOneDecider(): import('@senars/lm/system-one/decide').Decider | undefined {
    return this.systemOne.decider;
  }

  /** Get System One groundedness gate (for egress filtering). */
  getSystemOneGroundednessGate(): SystemOneRuntime['groundednessGate'] {
    return this.systemOne.groundednessGate;
  }

  /** Get System One trace grader (E4 agent-trace grading; undefined when disabled). */
  getSystemOneTraceGrader(): ((trace: TraceGradeInput) => Promise<TraceGradeResult>) | undefined {
    return this.systemOne.traceGrader;
  }

  /** CLM contrastive exemplar memory (zero-shot scoring; undefined when disabled). */
  getSystemOneContrastive(
    correlationId = 'default'
  ): import('@senars/lm/system-one/contrastive').ContrastiveMemory | undefined {
    return this.systemOne.enabled ? this.systemOne.getContrastive(correlationId) : undefined;
  }

  /** Refresh CLM contrastive exemplars from live state (hard negatives + calibration). */
  refreshSystemOneContrastive(episodic?: import('@senars/memory').EpisodicMemory): Promise<void> {
    return this.systemOne.refreshContrastive(this, episodic);
  }

  /** Phase C (REFACTOR.todo1): AIKR-bounded learning maintenance (decay + pressure-gated drain). */
  async consolidateLearning(options: { budget?: number } = {}): Promise<void> {
    return consolidateLearning(this, options);
  }
  /** Phase C (REFACTOR.todo1): periodic learning consolidation with interval check. */
  private async maybeConsolidateLearning(cycleCount: number, config: NARConfig): Promise<void> {
    const lc = config.learningConsolidation;
    if (!lc?.enabled || cycleCount % (lc.interval ?? 1) !== 0) return;
    await this.consolidateLearning({ budget: lc.budget });
  }
  /** Phase D (REFACTOR.todo2): the bounded mining bag, when config opts in. */
  getMiningBag(): MiningBag | undefined {
    return this.#miningBag;
  }

  /** Phase B (REFACTOR.todo2): the episodic consolidation process, when enabled in config. */
  getEpisodeConsolidator(): EpisodeConsolidator | undefined {
    return this.#episodeConsolidator;
  }

  /** Phase B: wire the summary sink post-construction (integrator owns persistence). */
  attachEpisodeConsolidatorSink(emit: (episode: Episode) => Promise<void> | void): void {
    this.#episodeConsolidator?.setSink(emit);
  }

  /** Check if System One is enabled and initialized. */
  isSystemOneEnabled(): boolean {
    return this.systemOne.enabled;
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

  /** The loaded rule table: enumerable, versioned, revertable (TODO29.a §5.10). */
  getRuleTable(): RuleTableStore {
    return this.ruleTable;
  }

  /** The seam's committed admissions and rejections, oldest evicted first. */
  getProposalLog(): readonly CognitiveEvent[] {
    return this.proposalLog.toArray();
  }

  /** Emit a judgment.resolved kernel event + Prometheus metric for a resolved proposition. */
  private readonly emitJudgmentResolved: ReturnType<typeof createTelemetryEmitter>;

  attachManifoldReflex(gameFocus: ReflexBindable): Reflex | undefined {
    return this.systemOne.attachManifoldReflex(gameFocus);
  }

  getFocusBag(): FocusBag {
    return this.games.getFocusBag();
  }

  attachGame(game: GameFocusOptions['game'], options: GameAttachOptions = {}): GameFocus {
    return this.games.attachGame(game, options);
  }

  /** Remove a game's focus from the bag and drop its scoped gates (no residue). */
  detachGame(id: string): boolean {
    return this.games.detachGame(id);
  }

  getAttachedGames(): string[] {
    return this.games.getAttachedGames();
  }

  /** Attach a ConversationGameFocus for the bot's conversation loop. */
  attachConversationGame(options: GameAttachOptions = {}): {
    focus: GameFocus;
    game: ConversationGame;
  } {
    return this.games.attachConversationGame(options);
  }

  /** Self-meta-game (TODO17b D20): lazy — focus step reports route improvement proposals. */
  getSelfMetaGame(): SelfMetaGameImpl {
    return this.games.getSelfMetaGame();
  }

  /** Bind an LMReflex (TODO17 C1): undefined when the System One dispatcher is disabled. */
  attachLMReflex(
    gameFocus: ReflexBindable,
    options: { maxCandidates?: number } = {}
  ): Reflex | undefined {
    return this.systemOne.attachLMReflex(gameFocus, options);
  }

  getMetricsCollector(): MetricsCollector {
    return this._metricsCollector;
  }

  /**
   * Replace the whole parameter graph. The live `CognitiveController` and its
   * `InferenceController` are reconfigured in place — nothing is rebuilt, so
   * every holder of a reference (this NAR, `NARExecution`, the stream pipeline)
   * sees the new strategies on its next cycle rather than after a swap.
   */
  reconfigure(params: CognitiveParameters): void {
    this.cognitiveController.reconfigure(params);
    this.io.setCognitiveParams(params);
  }

  setRLFP(rlfp: RLFPLearner): void {
    this.rlfp = rlfp;
  }

  /**
   * Provide external reward feedback to update policy.
   * Goes through the RewardGate (epistemic firewall) and if accepted, updates the RLFPLearner.
   * @param reward - Reward value between -1 and 1
   * @param context - Optional context about what the reward is for
   */
  async reward(
    reward: number,
    context?: string
  ): Promise<import('@senars/schemas/gate-io').RewardGateOutput> {
    return this.io.reward(reward, context);
  }

  inputTask(task: Task): void {
    const gate = this.gates.getPerceptionGate();
    const result = gate.admitTask(task.term, task.type, task.truth, 'nar-api', task.stamp.id);

    if (!result.admitted) {
      this.logger?.warn('Perception gate rejected task', {
        reason: result.rejectionReason,
        term: task.term.toString(),
      });
      return;
    }

    this.taskManager.addTask(task);
  }

  getLMClientStats() {
    return this._lmService?.getStats?.();
  }

  getModelRuleExecutionLog() {
    return this.processor.getModelRuleExecutionLog();
  }

  clearModelRuleExecutionLog() {
    this.processor.clearModelRuleExecutionLog();
  }

  getQualityModel() {
    return this.getModelWithFallback('quality');
  }

  getFastModel() {
    return this.getModelWithFallback('fast');
  }

  setConstitution(beliefs: Task[]): void {
    this._constitution = beliefs.map((b) => ({
      ...b,
      stamp: { ...b.stamp, source: 'CONSTITUTION' as const },
    }));
  }

  /**
   * Register constitution clauses from Narsese strings — the production
   * data source (TODO16 §1.9): `NARConfig.constitution` and composition
   * roots pass genome-declared rows here. An unparseable clause is refused
   * on the bus (`constitution:invalid-clause`), never silently dropped.
   */
  setConstitutionNarsese(clauses: readonly string[]): void {
    const tasks: Task[] = [];
    for (const clause of clauses) {
      const parsed = termParser.parseTask(clause);
      if (!parsed?.term) {
        this.systemEventBus?.emit('constitution:invalid-clause', { clause });
        continue;
      }
      tasks.push(createTask(parsed.term, 'belief', parsed.truth ?? Truth.NEUTRAL, NEUTRAL_BUDGET));
    }
    this.setConstitution(tasks);
  }

  getConstitution(): Task[] {
    return [...this._constitution];
  }

  checkConstitutionViolation(belief: Task): boolean {
    return this.violatesConstitution(belief.term);
  }

  attentionReport(): { concepts: Array<{ term: string; priority: number }>; total: number } {
    const concepts = this.memory.listConcepts();
    const top = selectTopN(concepts, 20, (c) => c.priority).map((c) => ({
      term: c.term.toString(),
      priority: c.priority,
    }));
    return { concepts: top, total: concepts.length };
  }

  loadDomain(domain: { name: string; beliefs: string[] }): void {
    for (const belief of domain.beliefs) this.io.input(belief);
  }

  async askNaturalLanguage(question: string): Promise<string> {
    return askNaturalLanguage(this, question);
  }

  getBeliefs(filter?: Record<string, unknown>): Task[] {
    return this.query.getBeliefs(filter);
  }

  getRevisionHistory(term: Term): Array<{
    truth: BeliefTruth;
    stampId: string;
    timestamp: number;
    source: 'input' | 'derivation' | 'revision' | 'inference';
  }> {
    return this.memory.getRevisionHistory(term);
  }

  getGoals(filter?: Record<string, unknown>): Task[] {
    return this.query.getGoals(filter);
  }

  getQuestions(filter?: Record<string, unknown>): Task[] {
    return this.query.getQuestions(filter);
  }

  queryTerm(term: Term, filter?: Record<string, unknown>) {
    return this.query.query(term, filter);
  }

  ask(question: string | Term) {
    return this.query.ask(question);
  }

  /** Ask a question and attach a verified derivation trace when one exists (M8). */
  async askWithDerivation(question: string | Term): Promise<Answer> {
    return askWithDerivation(this, question as string);
  }

  getDerivationHistory(task: Task) {
    return this.traceAPI.getDerivationHistory(task);
  }

  traceTerm(term: Term) {
    return this.traceAPI.trace(term);
  }

  explain(conclusion: Task) {
    return this.traceAPI.explain(conclusion);
  }

  /**
   * The formalizer bound to this runtime (CORE.19 C6): the hosted LM provider
   * when an LM is configured, the deterministic provider otherwise (D10).
   */
  getFormalizer(): Formalizer {
    return getFormalizer(this);
  }

  /** Perceive an utterance as a formalization proposal, without admitting it. */
  formalize(text: string, ctx?: NLContext): Promise<PerceivedInterpretation> {
    return formalize(this, text, ctx);
  }

  /**
   * The one neuro-symbolic admission path (CORE.19 C6.2): formalize, validate
   * with the firewall, admit through the perception gate, and store what was
   * admitted. Invalid candidates are rejected with a reason rather than faked.
   */
  async perceive(text: string, ctx?: NLContext): Promise<PerceivedAdmission> {
    return perceive(this, text, ctx);
  }

  /**
   * Explain how `conclusion` was derived, from the kernel's own rule-fire
   * records (CORE.19 C6.4). The engine facts are always engine-derived; an LM
   * paraphrase, when configured, is a labeled extra. Announces the explanation
   * on the bus so a consumer can follow it without new contract surface.
   */
  async explainDerivation(conclusion: string | Term): Promise<Explanation> {
    return explainDerivation(this, conclusion);
  }

  /**
   * Coexisting contradictory beliefs (CORE.19 C6.5): pairs of held beliefs whose
   * terms negate each other. Detection only — {@link explainConflict} cites the
   * provenance. Reads concept terms (the negation lives in its own concept) and
   * keeps only concepts that hold a belief.
   */
  findContradictions(): Array<{ a: string; b: string }> {
    return findContradictions(this);
  }

  /**
   * Show a conflict between two contradicted beliefs and the provenance of each
   * side, from the kernel's own rule-fire records (CORE.19 C6.5). Announces the
   * explanation on the bus with `conflict: true`, so a consumer follows it
   * without new contract surface.
   */
  async explainConflict(a: string | Term, b: string | Term): Promise<ConflictExplanation> {
    return explainConflict(this, a, b);
  }

  recordDerivations(count?: number) {
    this._metricsCollector.recordDerivations(count);
  }

  recordSteps(count?: number) {
    this._metricsCollector.recordSteps(count);
  }

  getMetrics() {
    return this._metricsCollector.getSummary();
  }

  async initializeLM(): Promise<void> {
    if (this._lmInitialized || !this._lmService) return;
    this.initializeLMRules(this._lmService);
  }

  async executeTool(name: string, args: Record<string, unknown>): Promise<ToolResult> {
    return this.tools.execute(name, args);
  }

  listTools(): Tool[] {
    return this.tools.list();
  }

  export() {
    return this.io.export();
  }

  import(data: any) {
    return this.io.import(data);
  }

  async saveToFile(filename: string): Promise<void> {
    await this.io.saveToFile(filename);
  }

  async loadFromFile(filename: string): Promise<void> {
    await this.io.loadFromFile(filename);
  }

  async getMemoryState(): Promise<any> {
    return this.io.getMemoryState();
  }

  async loadMemoryState(state: any): Promise<void> {
    await this.io.loadMemoryState(state);
  }

  async processHypothesisWithFeedback(hypothesis: Task): Promise<boolean> {
    return this.lm.processHypothesisWithFeedback(hypothesis);
  }

  async enrichMemoryWithLM(): Promise<void> {
    await this.lm.enrichMemory();
  }

  getEnrichmentStats() {
    return this.lm.getEnrichmentStats();
  }

  getFeedbackStats() {
    return this.lm.getFeedbackStats();
  }

  private stopLM(): void {
    this.lm.getEnricher()?.stop();
  }
  private getModelWithFallback(prefix: string) {
    return getModelWithFallback(this, prefix);
  }
  private initializeOptionalFeatures(): void {
    if (this.config.lmService) this.initializeLMRules(this.config.lmService);
    if (this.config.enableTools) this.initializeTools();
    if (this.config.enableSelf) this.self = new ReasoningAboutReasoning(this, {});
  }
  private async injectBootstrapGoals(): Promise<void> {
    return injectBootstrapGoals(this);
  }
  private initializeLMRules(lmService: LMService): void {
    initializeLMRules(
      this,
      LMRules.createAll(lmService as never, {
        callTimeoutMs: this.cognitiveController.getParams().lm.callTimeoutMs,
      })
    );
    this._lmInitialized = true;
  }
  private initializeTools(): void {
    initializeTools(this);
  }
}
