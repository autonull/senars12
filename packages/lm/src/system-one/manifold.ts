import { RevisionHistory } from '@senars/kernel/revision-history';
import type { ReasoningBudget } from '@senars/schemas';
import { assertDefined } from '@senars/util/assert';
import { monotonicNow, stopwatch } from '@senars/util/async';
import { unique } from '@senars/util/collections';
import { makeId } from '@senars/util/id';
import { clamp, clamp01, estimateTokens, mean, safeRatio, variance } from '@senars/util/numeric';
import { validateBatchQueries } from './algebra';
import {
  createDefaultCalibrationSuite,
  type DriftDemotionConfig,
  DriftDemotionManager,
  type IsotonicCalibrator,
  type RollingECEConfig,
  RollingECEMonitor,
} from './calibration';
import { applyCalibrationLock, assertLockMatches, type CalibrationLock } from './calibration-fit';
import { type ContrastiveMemory, rubricOf } from './contrastive';
import { composeProposition } from './distribution';
import { createAllHeads } from './head-specs';
import type { PerHeadConfig } from './heads/factory';
import type {
  BackendId,
  CalibrationVersion,
  ClassifyProposition,
  ConsensusResult,
  EmbeddingCache,
  EmbeddingPointer,
  EvaluateProposition,
  HeadResult,
  JudgmentHead,
  JudgmentManifold,
  JudgmentProposition,
  JudgmentQuery,
  ManifoldHealth,
  ModelDigest,
  QueryId,
  ResourceCost,
  RubricId,
} from './types';

export type { EmbeddingPointer, JudgmentManifold, JudgmentQuery } from './types';

import { SenarsError } from '@senars/errors/senars-error';

export interface ManifoldConfig {
  backendId: BackendId;
  modelDigest: ModelDigest;
  calibrationVersion: CalibrationVersion;
  embeddingCache: EmbeddingCache;
  heads: Map<string, JudgmentHead>;
  rollingECEConfig?: Partial<RollingECEConfig>;
  driftDemotionConfig?: Partial<DriftDemotionConfig>;
  maxBatchSize: number;
  maxLatencyMs: number;
  abstainThreshold: number;
  /** Optional callback invoked for each resolved judgment proposition.
   *  Allows consumers to emit kernel events and metrics without coupling the manifold to the event system. */
  onProposition?: (proposition: JudgmentProposition, query: JudgmentQuery) => void;
  /** Digest-pinned calibration lock (D2): fitted calibrators + per-head abstain thresholds. */
  calibrationLock?: CalibrationLock;
  /** CLM contrastive exemplar memory: zero-shot cosine fallback when heads are unfitted. */
  contrastive?: ContrastiveMemory;
  /** Retained head-registry revisions for revert (TODO16 §1.7/P7; default 16). */
  headHistoryLimit?: number;
}

/** One retained head-registry revision (RevisionHistory snapshot). */
export interface HeadRegistrySnapshot {
  readonly revision: number;
  readonly heads: ReadonlyMap<string, JudgmentHead>;
}

export class SystemOneManifold implements JudgmentManifold {
  #config: ManifoldConfig;
  #health: ManifoldHealth;
  #rollingECEMonitor: RollingECEMonitor;
  #driftDemotion: DriftDemotionManager;
  #cycleCounter = 0;
  #calibrators: Map<string, IsotonicCalibrator>;
  #contrastive?: ContrastiveMemory;
  /** Head-size recommendation (scaling laws): 0 when uncomputed. */
  #suggestedHeadSize = 0;
  /** Retained head-registry revisions — revert is a lookup (P7). */
  #headHistory: RevisionHistory<HeadRegistrySnapshot>;

  constructor(config: ManifoldConfig) {
    this.#config = config;
    this.#headHistory = new RevisionHistory<HeadRegistrySnapshot>(
      { revision: 0, heads: new Map(config.heads) },
      config.headHistoryLimit ?? 16
    );
    this.#contrastive = config.contrastive;
    this.#calibrators = createDefaultCalibrationSuite(config.calibrationVersion);
    if (config.calibrationLock) {
      assertLockMatches(config.calibrationLock, config.modelDigest);
      applyCalibrationLock(this.#calibrators, config.calibrationLock);
    }

    this.#rollingECEMonitor = new RollingECEMonitor(config.rollingECEConfig);
    this.#driftDemotion = new DriftDemotionManager(config.driftDemotionConfig);
    this.#driftDemotion.registerBackend(config.backendId, this.#calibrators);

    this.#health = {
      backendId: config.backendId,
      ready: true,
      breakerOpen: false,
      rollingEce: 0,
      queueDepth: 0,
    };
  }

  async judgeBatch(
    sharedContext: EmbeddingPointer,
    queries: readonly JudgmentQuery[],
    _budget: ReasoningBudget
  ): Promise<JudgmentProposition[]> {
    const elapsedBatch = stopwatch(monotonicNow);

    if (queries.length > this.#config.maxBatchSize) {
      throw new SenarsError(
        `Batch size ${queries.length} exceeds max ${this.#config.maxBatchSize}`,
        'CONFIGURATION_ERROR'
      );
    }

    validateBatchQueries(queries);

    const contextEmbedding = this.#config.embeddingCache.read(sharedContext);
    if (!contextEmbedding) {
      throw new SenarsError(`Embedding not found for pointer ${sharedContext}`, 'VALIDATION_ERROR');
    }

    this.#health.queueDepth = queries.length;
    const results: JudgmentProposition[] = [];
    // The batch's calibration reading, taken once: nothing in the loop records a
    // sample, so every query would otherwise recompute one number.
    const batchECE = this.#rollingECEMonitor.getRollingECE();

    for (const query of queries) {
      const rubric = rubricOf(query);
      const head = this.#config.heads.get(rubric);
      if (!head && !this.#contrastive?.has(rubric)) {
        throw new SenarsError(
          `No head registered for query: ${query.kind} ${rubric}`,
          'OPERATION_ERROR'
        );
      }

      const elapsedQuery = stopwatch(monotonicNow);
      let headResult: HeadResult;

      if (head) {
        try {
          headResult = await head.evaluate(contextEmbedding, query);
        } catch (_e) {
          headResult = {
            score: 0.5,
            abstained: true,
            abstainReason: 'timeout',
          };
        }
      } else {
        // Headless contrastive fallback (CLM zero-shot cosine scoring).
        const score = this.#contrastive?.score(contextEmbedding, rubric);
        headResult =
          score === undefined
            ? { score: 0.5, abstained: true, abstainReason: 'out-of-domain' }
            : { score, abstained: false };
      }

      const latencyMs = Math.ceil(elapsedQuery());

      const proposition = composeProposition(
        query,
        {
          queryId: makeId() as QueryId,
          backendId: this.#config.backendId,
          modelDigest: this.#config.modelDigest,
          calibration: {
            version: this.#config.calibrationVersion,
            ece: batchECE,
            fitted:
              head?.fitted === true ||
              (this.#calibrators.get(query.kind === 'classify' ? 'classify' : query.rubric)
                ?.fitted ??
                false),
          },
          latencyMs,
          cost: this.estimateCost(query, latencyMs),
          tier: 1,
          abstained: headResult.abstained,
          abstainReason: headResult.abstainReason,
        },
        query.kind === 'classify'
          ? { kind: 'classify', distribution: headResult.distribution }
          : { kind: 'evaluate', score: headResult.score, legend: headResult.legend }
      );
      results.push(proposition);

      // Emit telemetry via callback (kernel events + metrics)
      if (this.#config.onProposition) {
        this.#config.onProposition(proposition, query);
      }
    }

    const totalLatency = elapsedBatch();
    this.#setHealth('latency', totalLatency > this.#config.maxLatencyMs);

    this.#updateCalibration(results);
    this.#cycleCounter++;
    this.#checkDrift();

    this.#health.rollingEce = this.#rollingECEMonitor.getRollingECE();
    this.#health.queueDepth = 0;

    return results;
  }

  async consensus(
    sharedContext: EmbeddingPointer,
    query: JudgmentQuery,
    k: number,
    budget: ReasoningBudget
  ): Promise<ConsensusResult> {
    const fanout = Math.min(k, 3);
    const runs: JudgmentProposition[][] = [];

    // Sampled self-consistency (open technique): heads are deterministic, so
    // repeated judgments are salted per run index — agreement then measures
    // stability under seeded perturbation rather than trivially reading 1.0.
    for (let i = 0; i < fanout; i++) {
      const runQuery =
        i === 0
          ? query
          : ({ ...query, instruction: query.instruction + '\u200b'.repeat(i) } as JudgmentQuery);
      const batch = await this.judgeBatch(sharedContext, [runQuery], budget);
      runs.push(batch);
    }

    const first = assertDefined(runs[0]?.[0], 'manifold ensemble produced no verdict');
    let agreement = 1.0;

    if (first.kind === 'classify') {
      const topOptions = runs.map((r) => (r[0]! as ClassifyProposition).top.option);
      agreement = safeRatio(1, unique(topOptions).length);
    } else {
      const scores = runs.map((r) => (r[0]! as EvaluateProposition).score);
      agreement = clamp01(1 - variance(scores) * 4);
    }

    return {
      proposition: first,
      agreement,
      independent: fanout <= 1,
    };
  }

  health(): ManifoldHealth {
    return { ...this.#health };
  }

  getEmbeddingCache(): EmbeddingCache {
    return this.#config.embeddingCache;
  }

  getCalibrators(): ReadonlyMap<string, IsotonicCalibrator> {
    return this.#calibrators;
  }

  /** Registered judgment heads (Phase F, audit M4 — replaces private-name reach-in). */
  getHeads(): ReadonlyMap<string, JudgmentHead> {
    return this.#config.heads;
  }

  getDriftDemotionManager(): DriftDemotionManager {
    return this.#driftDemotion;
  }

  setDemoted(demoted: boolean): void {
    this.#setHealth('manual', demoted);
  }

  registerHead(head: JudgmentHead): void {
    this.#config.heads.set(head.rubric, head);
    this.#headHistory.retain({
      revision: this.#headHistory.current.revision + 1,
      heads: new Map(this.#config.heads),
    });
  }

  /** Current head-registry revision (0 = as constructed). */
  get headRevision(): number {
    return this.#headHistory.current.revision;
  }

  /**
   * Revert the head registry to a retained revision (auto-rollback on
   * standing drift, P7): the live map is restored in place so existing
   * `getHeads()` references observe the revert. Unknown revision ⇒ false.
   */
  revertHeads(revision: number): boolean {
    const snapshot = this.#headHistory.find(revision);
    if (!snapshot) return false;
    this.#config.heads.clear();
    for (const [rubric, head] of snapshot.heads) this.#config.heads.set(rubric, head);
    this.#headHistory.retain({
      revision: this.#headHistory.current.revision + 1,
      heads: new Map(this.#config.heads),
    });
    return true;
  }

  /** Per-head abstain thresholds from the loaded calibration lock (empty when unfitted). */
  getAbstainThresholds(): ReadonlyMap<string, number> {
    return new Map(
      (this.#config.calibrationLock?.heads ?? []).map((e) => [e.headId, e.abstainThreshold])
    );
  }

  getCalibrationLock(): CalibrationLock | undefined {
    return this.#config.calibrationLock;
  }

  /**
   * Single health reducer (B9/X25): `ready`/`breakerOpen` derive exclusively from the
   * active cause set. Causes: 'latency' (trips on slow batch, recovers on next healthy
   * batch), 'drift' (demotion manager), 'manual' (setDemoted).
   */
  #healthCauses: { latency: boolean; drift: boolean; manual: boolean } = {
    latency: false,
    drift: false,
    manual: false,
  };

  #setHealth(cause: 'latency' | 'drift' | 'manual', active: boolean): void {
    this.#healthCauses[cause] = active;
    const { latency, drift, manual } = this.#healthCauses;
    this.#health.ready = !(drift || manual);
    this.#health.breakerOpen = latency || drift || manual;
  }

  #estimateCost(query: JudgmentQuery, latencyMs: number): ResourceCost {
    const baseTokens = estimateTokens(query.instruction);
    return {
      tokensIn: Math.ceil(baseTokens),
      tokensOut: 0,
      computeMs: latencyMs,
      memoryMb: 4,
    };
  }

  estimateCost = this.#estimateCost.bind(this);

  #updateCalibration(results: JudgmentProposition[]): void {
    // Do NOT update calibrators with self-supervised predictions (observed: predicted).
    // Calibrators are only updated from real labels sourced from JudgmentDataset (Phase D).
    // Until then, they remain in unfitted state (fitted: false) and report ECE honestly.

    const totalSamples = results.length;
    // `mean` already divides by the count: dividing again reported the mean
    // calibration error as its square, for every head.
    const avgECE = mean(this.#calibrators.values(), (c) => c.getECE());
    this.#rollingECEMonitor.record(avgECE, totalSamples);
  }

  #checkDrift(): void {
    const driftResult = this.#driftDemotion.updateCycle(this.#config.backendId, this.#cycleCounter);
    if (driftResult) this.#setHealth('drift', driftResult.demoted);

    const health = this.#driftDemotion.getHealth(this.#config.backendId);
    if (health) this.#setHealth('drift', health.isDemoted);
  }

  syncHealth(): void {
    const health = this.#driftDemotion.getHealth(this.#config.backendId);
    if (health) this.#setHealth('drift', health.isDemoted);
  }

  /** Register or update the telemetry callback for resolved propositions. */
  setPropositionCallback(callback: ManifoldConfig['onProposition']): void {
    this.#config.onProposition = callback;
  }

  /** Current telemetry callback (enables multi-consumer chaining). */
  getPropositionCallback(): ManifoldConfig['onProposition'] {
    return this.#config.onProposition;
  }

  getContrastiveMemory(): ContrastiveMemory | undefined {
    return this.#contrastive;
  }

  /**
   * CLM scaling-law head sizing (Kwok et al. 2026): optimal projection-head
   * width grows as a power law in the labeled-data budget. With N labels and
   * embedding dim D: width = clamp(D · (N/N₀)^0.18, 8, D) — N₀ = 64 labels at
   * full width. Returns the recommended width and stores it for telemetry.
   */
  suggestHeadSize(labelCount: number, embeddingDim = 384): number {
    if (labelCount <= 0) return 0;
    const n0 = 64;
    const raw = embeddingDim * (labelCount / n0) ** 0.18;
    const width = Math.round(clamp(raw, 8, embeddingDim));
    this.#suggestedHeadSize = width;
    return width;
  }

  getLastSuggestedHeadSize(): number {
    return this.#suggestedHeadSize;
  }
}

export function createManifold(
  embeddingCache: EmbeddingCache,
  config: Partial<ManifoldConfig> & { perHeadConfig?: Record<string, PerHeadConfig> } = {}
): SystemOneManifold {
  const backendId = (config.backendId ?? 'encoder-wasm-s1') as BackendId;
  const modelDigest = (config.modelDigest ?? 'sha256:all-MiniLM-L6-v2-heads-v1') as ModelDigest;
  const calibrationVersion = (config.calibrationVersion ?? 'v2.4.1') as CalibrationVersion;

  const abstainThreshold = config.abstainThreshold ?? 0.3;
  const perHeadConfig = config.perHeadConfig ?? {};

  const factoryOptions = { calibrationVersion, embeddingCache, abstainThreshold, perHeadConfig };

  const heads = createAllHeads(factoryOptions);

  const manifoldConfig: ManifoldConfig = {
    backendId,
    modelDigest,
    calibrationVersion,
    embeddingCache,
    heads,
    maxBatchSize: config.maxBatchSize ?? 64,
    maxLatencyMs: config.maxLatencyMs ?? 33,
    abstainThreshold,
    rollingECEConfig: config.rollingECEConfig,
    driftDemotionConfig: config.driftDemotionConfig,
    onProposition: config.onProposition,
    calibrationLock: config.calibrationLock,
    contrastive: config.contrastive,
  };

  return new SystemOneManifold(manifoldConfig);
}
