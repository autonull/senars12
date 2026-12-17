import type { SystemOneConfig as SystemOneConfigSchema } from '@senars/config';
import { cachePath } from '@senars/config';
import type { ReasoningBudget } from '@senars/schemas';
import { BoundedMap } from '@senars/util/bounded-map';
import { createLogger } from '@senars/util/logger';
import { randomSourceOf } from '@senars/util/random';
import type { ReflexBindable } from '@senars/focus/GameFocus';
import { ThreadScope } from '@senars/kernel/thread-scope';
import type { LMService } from '@senars/lm';
import { embeddingRuntime, resolveEmbeddingGenerator } from '@senars/lm/embedding-runtime';
import { ContrastiveMemory } from '@senars/lm/system-one/contrastive';
import { createLMServiceCortex } from '@senars/lm/system-one/cortex-adapter';
import {
  type ChooseRequest,
  type ChooseResult,
  createDecider,
  type DecideRequest,
  type DecideResult,
  type Decider,
} from '@senars/lm/system-one/decide';
import { createDispatcher, type DispatcherOptions, StubCortex } from '@senars/lm/system-one/dispatcher';
import { JudgmentDataset } from '@senars/lm/system-one/distill';
import { createEmbeddingCache, type EmbeddingCache } from '@senars/lm/system-one/embedding-cache';
import { createGroundednessGate } from '@senars/lm/system-one/groundedness-gate';
import {
  type BeliefSource,
  mineHardNegatives,
  seedContrastiveMemory,
} from '@senars/lm/system-one/hard-negatives';
import { createHttpManifold } from '@senars/lm/system-one/http-manifold';
import {
  createJudgmentPipeline,
  type JudgmentPipeline,
  type PipelineSpec,
} from '@senars/lm/system-one/judgment-pipeline';
import { LMReflex } from '@senars/lm/system-one/lm-reflex';
import { createManifold, type ManifoldConfig } from '@senars/lm/system-one/manifold';
import { ManifoldReflex } from '@senars/lm/system-one/manifold-reflex';
import { loadHeadArtifacts } from '@senars/lm/system-one/head-artifacts';
import type { RewardHeadScorer } from '@senars/lm/system-one/manifold-rl-agent';
import type { TraceGradeInput, TraceGradeResult } from '@senars/lm/system-one/trace-grader';
import { createTraceGrader } from '@senars/lm/system-one/trace-grader';
import type {
  CognitiveDispatcher,
  JudgmentManifold,
  JudgmentProposition,
  JudgmentQuery,
} from '@senars/lm/system-one/types';
import { createSystemOneBudget, DEFAULT_SYNTHESIS_CANDIDATES } from '@senars/lm/system-one/types';
import { composeModelDigest, encoderDigest } from '@senars/lm/system-one/wasi-runtime';
import { recordEmbeddingCacheEvent } from '@senars/metrics/prometheus';
import type { NARConfig } from '@senars/nar/config';
import { EpsilonGreedyReflex } from '@senars/reflex/EpsilonGreedyReflex';
import type { Reflex } from '@senars/reflex/Reflex';

/**
 * System One runtime (extracted from NAR — M2): owns the Tier-1 manifold,
 * embedding cache, dispatcher, groundedness/trace components and their
 * telemetry. Inert unless `config.systemOne.enabled`.
 */
/** Correlation ids whose latest trace grade is retained for retrospect (default 1000). */
const MAX_TRACE_GRADES = 1000;

export class SystemOneRuntime {
  readonly embeddingCache?: EmbeddingCache;
  readonly manifold?: JudgmentManifold;
  readonly dispatcher?: CognitiveDispatcher;
  /** TODO23 unified decision facade (heads + contrastive + router), `decide`/`choose`. */
  readonly decider?: Decider;
  /** The System One egress gate. Its own factory's signature, which always verdicts. */
  readonly groundednessGate?: ReturnType<typeof createGroundednessGate>;
  readonly traceGrader?: (trace: TraceGradeInput) => Promise<TraceGradeResult>;
  /** TODO24: correlationId → last trace quality, for retrospect strategy audit. */
  readonly traceGradeHistory = new BoundedMap<string, number>({
    maxSize: MAX_TRACE_GRADES,
    eviction: 'lru',
  });
  readonly dataset?: JudgmentDataset;
  /** Phase E: JudgmentPipeline for comprehensive manifold evaluation (ADR-008). */
  readonly judgmentPipeline?: JudgmentPipeline;
  /** Optional reward head scorer for ManifoldRLAgent (loaded from artifact when configured). */
  readonly rewardHead?: RewardHeadScorer;
  /** Internal promise for async reward head loading. */
  readonly #rewardHeadPromise?: Promise<RewardHeadScorer | undefined>;

  private readonly config: NARConfig;
  private readonly logger: ReturnType<typeof createLogger>;
  /** Per-runtime correlation scopes (TODO15 D10 — no process global). */
  private readonly threadScope: ThreadScope;

  /** The ε-greedy fallback every reflex path attaches; one construction, one stream (TODO28 §7.3). */
  private incumbentReflex(name: string): EpsilonGreedyReflex {
    return new EpsilonGreedyReflex(name, {
      numArms: 10,
      epsilon: 0.1,
      rng: randomSourceOf(this.config.rng),
    });
  }

  /**
   * Get a per-correlationId ContrastiveMemory instance.
   * Uses ThreadScope for isolation; single-correlationId path is byte-identical.
   */
  getContrastive(correlationId: string): ContrastiveMemory {
    const scope = this.threadScope.get(correlationId);
    scope.contrastiveMemory ??= new ContrastiveMemory();
    return scope.contrastiveMemory as ContrastiveMemory;
  }

  constructor(
    config: NARConfig,
    opts: {
      lmService?: LMService;
      onJudgmentResolved: (proposition: JudgmentProposition, query: JudgmentQuery) => void;
      logger?: ReturnType<typeof createLogger>;
      threadScope?: ThreadScope;
    } & Pick<DispatcherOptions, 'budgetGate'>
  ) {
    this.threadScope = opts.threadScope ?? new ThreadScope();
    this.config = config;
    this.logger = opts.logger ?? createLogger({ scope: 'NAR.SystemOne' });
    const systemOneConfig = config.systemOne;
    const logger = this.logger;
    if (!systemOneConfig?.enabled) return;

    // Create embedding cache (zero-copy, pooled Float32Array)
    const encoderConfig =
      systemOneConfig.manifold && !('judgeBatch' in systemOneConfig.manifold)
        ? (systemOneConfig.manifold as SystemOneConfigSchema['manifold']).encoder
        : undefined;
    const encoder = resolveEmbeddingGenerator(embeddingRuntime, encoderConfig);
    const embeddingCache =
      systemOneConfig.embeddingCache ??
      createEmbeddingCache({
        maxSize: 10000,
        ttlMs: 300_000,
        // A generator that only reveals its width on the first vector (the
        // embedded GGUF) passes `undefined`, and the cache allocates to the
        // vector it receives. A declared width still validates.
        ...(encoder.dimension > 0 ? { dimension: encoder.dimension } : {}),
        generator: encoder,
        metricsSink: recordEmbeddingCacheEvent,
      });
    this.embeddingCache = embeddingCache;

    // Use default correlationId for manifold/dispatcher/decider-level contrastive
    // (single-correlationId path byte-identical)
    const defaultContrastive = this.getContrastive('default');

    // Create manifold with per-head config from systemOne config
    let manifold: JudgmentManifold;
    const manifoldFileConfig = systemOneConfig.manifold as
      | SystemOneConfigSchema['manifold']
      | undefined;
    if (manifoldFileConfig?.provider === 'http' && manifoldFileConfig.endpoint) {
      // D4: remote judge over the /v1/systemone wire shape; local cache still
      // produces the context embedding; remote results are untrusted (LLM_PRIOR ceiling).
      manifold = createHttpManifold({
        endpoint: manifoldFileConfig.endpoint,
        embeddingCache,
        timeoutMs: manifoldFileConfig.timeoutMs,
      });
    } else if (systemOneConfig.manifold && 'judgeBatch' in systemOneConfig.manifold) {
      // Pre-built manifold provided
      manifold = systemOneConfig.manifold as JudgmentManifold;
    } else {
      const manifoldConfig = (systemOneConfig.manifold as SystemOneConfigSchema['manifold']) ?? {};
      const perHeadConfig: Record<string, any> = {};
      if (manifoldConfig.heads) {
        for (const [key, headConfig] of Object.entries(manifoldConfig.heads)) {
          perHeadConfig[key] = {
            modelDigest: headConfig.modelDigest,
            calibrationVersion: headConfig.calibrationVersion,
            abstainThreshold: headConfig.abstainThreshold,
            enabled: headConfig.enabled,
          };
        }
      }

      manifold = createManifold(embeddingCache, {
        backendId: 'encoder-wasm-s1' as any,
        modelDigest: composeModelDigest(
          encoderDigest(
            encoder.modelId ?? encoderConfig?.modelId ?? 'Xenova/all-MiniLM-L6-v2',
            encoder.dimension > 0 ? encoder.dimension : (encoderConfig?.dimension ?? 384)
          ),
          'all-MiniLM-L6-v2-heads-v1'
        ) as any,
        calibrationVersion: 'v2.4.1' as any,
        perHeadConfig,
        maxBatchSize: 64,
        maxLatencyMs: 33,
        abstainThreshold: 0.3,
        contrastive: defaultContrastive,
      });
    }

    this.manifold = manifold;

    // Phase E: Create JudgmentPipeline for comprehensive evaluation (ADR-008)
    // Uses the same heads as the manifold but with full pipeline composition
    this.judgmentPipeline = createJudgmentPipeline();

    // Emit judgment.resolved telemetry from the real Tier 1 manifold
    if ('setPropositionCallback' in manifold) {
      // The callback pair is on the concrete Manifold, not on the JudgmentManifold
      // interface, so the guard above is what narrows it.
      type PropositionCallback = NonNullable<ManifoldConfig['onProposition']>;
      const m = manifold as {
        setPropositionCallback: (cb: PropositionCallback) => void;
        getPropositionCallback?: () => PropositionCallback | undefined;
      };
      const previous = m.getPropositionCallback?.();
      m.setPropositionCallback((proposition, query) => {
        previous?.(proposition, query);
        opts.onJudgmentResolved(proposition, query);
      });
    }

    // Create cortex adapter if provider is not 'off'
    let cortex: import('@senars/lm/system-one/types').GenerativeCortex;
    if (
      systemOneConfig.cortex?.provider &&
      systemOneConfig.cortex.provider !== 'off' &&
      opts.lmService
    ) {
      cortex = createLMServiceCortex({
        lmService: opts.lmService,
        grammar: 'narsese-term',
        temperature: 0,
        model: systemOneConfig.cortex?.model,
      });
    } else {
      cortex = new StubCortex('off');
    }

    // Create dispatcher with all four tiers (real manifold as Tier 1)
    this.dispatcher = createDispatcher(
      true,
      {
        embeddingCache,
        tier1Manifold: manifold,
        provisional: {
          cInitial: systemOneConfig.provisional?.cInitial ?? 0.1,
          decayRate: systemOneConfig.provisional?.decayRate ?? 0.3,
          maxTtlMs: systemOneConfig.provisional?.maxTtlMs ?? 30_000,
        },
        contrastive: defaultContrastive,
        budgetGate: opts.budgetGate,
      },
      cortex
    );

    // TODO23: unified decision facade — one typed entry point composing the
    // tiered judge path, the CLM contrastive layer, and confidence routing.
    this.decider = createDecider({
      judge: (pointer, queries, budget) => this.dispatcher!.judge(pointer, queries, budget),
      embeddingCache,
      contrastive: defaultContrastive,
      maxBatchSize: 64,
    });

    // Create groundedness gate for egress filtering (per-correlationId contrastive)
    this.groundednessGate = createGroundednessGate({
      manifold,
      embeddingCache,
      threshold: 0.7,
      getContrastive: (cid) => this.getContrastive(cid),
    });

    // E4: trace grader over the live manifold; dataset auto-flush (D3) when enabled
    const datasetPath = systemOneConfig.distillation?.datasetPath;
    let dataset: JudgmentDataset | undefined;
    if (datasetPath) {
      const basePath = cachePath('systemone', 'dataset');
      dataset = new JudgmentDataset(basePath);
      if (systemOneConfig.distillation?.autoFlush) {
        dataset.startAutoFlush(datasetPath);
      }
    }
    this.dataset = dataset;

    // Load reward head artifact if configured (for ManifoldRLAgent selection scoring)
    const rewardHeadConfig = systemOneConfig.rl?.rewardHead;
    if (rewardHeadConfig?.artifactPath) {
      this.#rewardHeadPromise = (async () => {
        try {
          const head = await loadHeadArtifacts(rewardHeadConfig.artifactPath, rewardHeadConfig.modelDigest);
          this.rewardHead = head;
          logger.info('Reward head loaded', { artifactPath: rewardHeadConfig.artifactPath });
          return head;
        } catch (err) {
          logger.error('Failed to load reward head artifact', { err: String(err), artifactPath: rewardHeadConfig.artifactPath });
          return undefined;
        }
      })();
    }

    this.traceGrader = createTraceGrader({
      manifold,
      embeddingCache,
      dataset,
      getContrastive: (cid) => this.getContrastive(cid),
    });
    // TODO24: record correlationId → quality per graded trace (strategy audit).
    const traceGrader = this.traceGrader;
    this.traceGrader = async (trace) => {
      const result = await traceGrader(trace);
      const quality = result.groundedness?.abstained
        ? result.contrastiveQuality
        : result.groundedness?.score;
      if (trace.correlationId && quality !== undefined) {
        this.traceGradeHistory.set(trace.correlationId, quality);
      }
      return result;
    };

    logger.info('System One initialized', {
      manifold: this.manifold ? 'enabled' : 'disabled',
      dispatcher: this.dispatcher ? 'enabled' : 'disabled',
      cortex: systemOneConfig.cortex?.provider ?? 'off',
    });
  }

  private get s1Budget(): ReasoningBudget {
    return this.config.systemOne?.reasoningBudget ?? DEFAULT_S1_BUDGET;
  }

  get enabled(): boolean {
    return this.dispatcher !== undefined;
  }

  /** Unified decision over heads + contrastive + router; undefined when disabled. */
  async decide(request: DecideRequest): Promise<DecideResult | undefined> {
    return this.decider?.decide(request);
  }

  /** Candidate-set decision (distribution + abstain + provenance); undefined when disabled. */
  async choose(request: ChooseRequest): Promise<ChooseResult | undefined> {
    return this.decider?.choose(request);
  }

  /**
   * CLM contrastive refresh: mine hard negatives from live NAR state
   * (belief contradictions + episodic errors), fold in accepted rows from
   * the distillation dataset as positives, seed the exemplar memory,
   * and refit InfoNCE calibrations. Idempotent; no-op when System One is
   * disabled or no belief source is supplied.
   * Uses 'default' correlationId for maintenance operations.
   */
  async refreshContrastive(
    nar?: BeliefSource,
    episodic?: import('@senars/memory/EpisodicMemory').EpisodicMemory
  ): Promise<void> {
    if (!this.embeddingCache || !nar) return;
    const contrastive = this.getContrastive('default');
    const mined = await mineHardNegatives(nar, episodic, { limit: 64 });
    await seedContrastiveMemory(mined, contrastive, this.embeddingCache);
    if (this.dataset) {
      const positives = this.dataset
        .all()
        .filter((l) => l.source === 'conversation' && l.domain !== 'ood' && (l.score ?? 0) >= 0.7)
        .map((l) => this.dataset!.getVector(l.evidenceId))
        .filter((v): v is Float32Array => !!v);
      if (positives.length > 0) contrastive.addEmbeddings('groundedness', { positives });
    }
    contrastive.calibrateAll();
  }

  /**
   * Create and bind a ManifoldReflex to a GameFocus.
   * Returns the created reflex for external management, or undefined if System One is disabled.
   */
  attachManifoldReflex(gameFocus: ReflexBindable): Reflex | undefined {
    if (!this.dispatcher || !this.manifold || !this.embeddingCache) return undefined;

    // Create incumbent reflex as fallback
    const incumbentReflex = this.incumbentReflex('incumbent');

    // Create ManifoldReflex with incumbent fallback
    const manifoldReflex = new ManifoldReflex(incumbentReflex);

    // Bind to the GameFocus
    gameFocus.bindReflex(manifoldReflex);

    // Prefetch at the attend stage of each GameFocus step (C1) — the async gap is
    // absorbed before the synchronous propose contract.
    gameFocus.setReflexPrefetchContext?.({
      manifold: this.manifold,
      embeddingCache: this.embeddingCache,
      budget: this.s1Budget,
    });

    this.logger.info('ManifoldReflex attached to GameFocus');
    return manifoldReflex;
  }

  /**
   * Create and bind an LMReflex to a GameFocus (TODO17 C1): a real LM decides
   * per tick under a GBNF action grammar; the manifold judges its candidates.
   * Undefined when System One (dispatcher) is disabled.
   */
  attachLMReflex(
    gameFocus: ReflexBindable,
    options: { maxCandidates?: number } = {}
  ): Reflex | undefined {
    if (!this.dispatcher || !this.embeddingCache || !this.manifold) return undefined;

    const incumbent = this.incumbentReflex('lm-incumbent');
    const lmReflex = new LMReflex({
      fallback: incumbent,
      dispatcher: this.dispatcher,
      embeddingCache: this.embeddingCache,
      budget: this.s1Budget,
      dataset: this.dataset,
      maxCandidates:
        options.maxCandidates ??
        this.config.systemOne?.lmReflex?.maxCandidates ??
        DEFAULT_SYNTHESIS_CANDIDATES,
      contrastive: this.getContrastive('default'),
    });
    gameFocus.bindReflex(lmReflex);
    gameFocus.setReflexPrefetchContext?.({
      manifold: this.manifold,
      embeddingCache: this.embeddingCache,
      budget: lmReflex.budget,
    });
    this.logger.info('LMReflex attached to GameFocus');
    return lmReflex;
  }

  /**
   * Register credit assignment oracles with the oracle registry.
   * Wires the reward head (if loaded) into the ManifoldRLAgent options.
   * Returns the created oracles for external management.
   */
  async registerCreditAssignmentOracles(
    registry: import('@senars/oracles/oracle').OracleRegistry,
    pinStore?: import('@senars/oracles/pins').OraclePinStore
  ): Promise<import('@senars/oracles/credit-assignment').CreditAssignmentOracle[]> {
    const { registerCreditAssignmentOracles } = await import('@senars/oracles/credit-assignment');
    const { ManifoldRLAgent } = await import('@senars/lm/system-one/manifold-rl-agent');
    type ManifoldRLAgentOptions = import('@senars/lm/system-one/manifold-rl-agent').ManifoldRLAgentOptions;

    // Wait for reward head to load if loading
    if (this.#rewardHeadPromise) {
      await this.#rewardHeadPromise;
    }

    const agentOptions: Partial<ManifoldRLAgentOptions> = {};
    if (this.rewardHead) {
      agentOptions.rewardHead = this.rewardHead;
    }
    if (this.config.systemOne?.rl?.policy) {
      agentOptions.policy = this.config.systemOne.rl.policy;
    }
    if (this.config.systemOne?.rl?.epsilon !== undefined) {
      agentOptions.epsilon = this.config.systemOne.rl.epsilon;
    }
    if (this.config.systemOne?.rl?.ucbC !== undefined) {
      agentOptions.ucbC = this.config.systemOne.rl.ucbC;
    }
    if (this.config.systemOne?.rl?.feasibilityMask !== undefined) {
      agentOptions.feasibilityMask = this.config.systemOne.rl.feasibilityMask;
    }
    if (this.config.systemOne?.rl?.riskFloor !== undefined) {
      agentOptions.riskFloor = this.config.systemOne.rl.riskFloor;
    }
    if (this.config.systemOne?.rl?.labelOutcomes !== undefined) {
      agentOptions.labelOutcomes = this.config.systemOne.rl.labelOutcomes;
    }

    return registerCreditAssignmentOracles(
      registry,
      this.embeddingCache!,
      this.manifold!,
      this.s1Budget,
      this.dataset,
      agentOptions,
      pinStore
    );
  }
}

const DEFAULT_S1_BUDGET: ReasoningBudget = createSystemOneBudget();
