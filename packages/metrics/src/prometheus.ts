import { Counter, collectDefaultMetrics, Gauge, Registry } from '@prometheus-io/client';
import { CIRCUIT_STATES, type CircuitState } from '@senars/types/llm';
import { clamp01 } from '@senars/util/numeric';

// Create a registry for our metrics
export const prometheusRegistry = new Registry();

// Add default Node.js metrics (CPU, memory, etc.)
collectDefaultMetrics({ register: prometheusRegistry, prefix: 'senars_' });

/**
 * Every metric in this file, registered against the one registry via registerMetric().
 * This avoids the prom-client pattern of passing `registers` in the constructor.
 * Types are `any` because @prometheus-io/client types don't support label inference.
 */
const counter = (config: { name: string; help: string; labelNames: string[] }): any => {
  const c = new Counter(config as any);
  prometheusRegistry.registerMetric(c);
  return c;
};

const gauge = (config: { name: string; help: string; labelNames: string[] }): any => {
  const g = new Gauge(config as any);
  prometheusRegistry.registerMetric(g);
  return g;
};

/** Generic counters for the measurement port's open-ended record facet (C57). */
const genericCounters = new Map<string, any>();

export function incGenericCounter(
  name: string,
  labels: Readonly<Record<string, string>>,
  value: number
): void {
  const labelNames = Object.keys(labels).sort();
  const key = `${name}|${labelNames.join(',')}`;
  let c = genericCounters.get(key);
  if (!c) {
    const safe = name.replace(/[^a-zA-Z0-9_:]/g, '_');
    c = counter({
      name: /^[a-zA-Z_:]/.test(safe) ? safe : `senars_${safe}`,
      help: `Generic measurement ${name}`,
      labelNames,
    });
    genericCounters.set(key, c);
  }
  c.inc({ ...labels }, value);
}

// LM probe metrics
const lmProbeTotal = counter({
  name: 'senars_lm_probe_total',
  help: 'Total number of LM health probes',
  labelNames: ['provider', 'result'],
});

// Circuit breaker state metrics
const lmCircuitState = gauge({
  name: 'senars_lm_circuit_state',
  help: 'Current circuit breaker state (0=closed, 1=half-open, 2=open)',
  labelNames: ['provider', 'state'],
});

const lmSpendTokens = counter({
  name: 'lm_spend_tokens',
  help: 'H3: cumulative spend-accounted tokens per provider',
  labelNames: ['provider'],
});

const lmSpendCostMilli = counter({
  name: 'lm_spend_cost_milli',
  help: 'H3: cumulative cost in milli-dollars per provider',
  labelNames: ['provider'],
});

// Derivation metrics
const derivationsTotal = counter({
  name: 'senars_derivations_total',
  help: 'Total number of derivations',
  labelNames: ['rule', 'result'], // result: success, failure
});

const derivationDurationMs = gauge({
  name: 'senars_derivation_duration_ms',
  help: 'Duration of last derivation in milliseconds',
  labelNames: ['rule'],
});

// Helper functions to update metrics
export function recordLmProbe(provider: string, success: boolean): void {
  lmProbeTotal.inc({ provider, result: success ? 'success' : 'failure' });
}

export function recordCircuitBreakerState(provider: string, state: CircuitState): void {
  // Reset all states for this provider
  CIRCUIT_STATES.forEach((s) => {
    lmCircuitState.set({ provider, state: s }, s === state ? 1 : 0);
  });
}

export function recordLmSpend(provider: string, tokens: number, costMilli: number): void {
  lmSpendTokens.inc({ provider }, tokens);
  lmSpendCostMilli.inc({ provider }, costMilli);
}

export function recordDerivation(rule: string, success: boolean, durationMs: number): void {
  derivationsTotal.inc({ rule, result: success ? 'success' : 'failure' });
  derivationDurationMs.set({ rule }, durationMs);
}

// ─── System One (TODO16 §11.2) ──────────────────────────────────────────────

export const systemoneJudgmentsTotal = counter({
  name: 'senars_systemone_judgments_total',
  help: 'Total System One judgments resolved',
  labelNames: ['axis', 'shape', 'tier', 'abstained'] as const,
});

const systemoneJudgmentLatencyMs = gauge({
  name: 'senars_systemone_judgment_latency_ms',
  help: 'System One judgment latency (ms) by tier',
  labelNames: ['tier'] as const,
});

export function recordJudgmentMetric(
  axis: string,
  shape: string,
  tier: number,
  abstained: boolean,
  latencyMs: number
): void {
  systemoneJudgmentsTotal.inc({ axis, shape, tier: String(tier), abstained: String(abstained) });
  systemoneJudgmentLatencyMs.set({ tier: String(tier) }, latencyMs);
}

// O4 (TODO20): gate decisions, vetoes, schema promotions, handovers, bag pressure
export const gateDecisionsTotal = counter({
  name: 'senars_gate_decisions_total',
  help: 'Gate decisions by gate type and outcome',
  labelNames: ['gate', 'decision'] as const,
});

export const gateVetoesTotal = counter({
  name: 'senars_gate_vetoes_total',
  help: 'Gate vetoes by gate type and reason',
  labelNames: ['gate', 'reason'] as const,
});

export const schemaPromotionsTotal = counter({
  name: 'senars_schema_promotions_total',
  help: 'Schemas promoted into the schema store',
  labelNames: ['scope'] as const,
});

export const handoversTotal = counter({
  name: 'senars_handovers_total',
  help: 'Review-band handovers to the heuristic baseline (GameFocus E2)',
  labelNames: [] as const,
});

export const bagPressure = gauge({
  name: 'senars_bag_pressure',
  help: 'Priority-bag pressure by bag name',
  labelNames: ['bag'] as const,
});

const embeddingCacheHitsTotal = counter({
  name: 'senars_embedding_cache_hits_total',
  help: 'System One embedding cache hits',
  labelNames: [] as const,
});

const embeddingCacheMissesTotal = counter({
  name: 'senars_embedding_cache_misses_total',
  help: 'System One embedding cache misses',
  labelNames: [] as const,
});

const embeddingCacheEvictionsTotal = counter({
  name: 'senars_embedding_cache_evictions_total',
  help: 'System One embedding cache LRU evictions',
  labelNames: [] as const,
});

const embeddingCacheSize = gauge({
  name: 'senars_embedding_cache_size',
  help: 'Current System One embedding cache entry count',
  labelNames: [] as const,
});

/** P2/§5s: per-event cache telemetry (no object churn in the hot path). */
export function recordEmbeddingCacheEvent(event: 'hit' | 'miss' | 'eviction', size: number): void {
  if (event === 'hit') embeddingCacheHitsTotal.inc();
  else if (event === 'miss') embeddingCacheMissesTotal.inc();
  else embeddingCacheEvictionsTotal.inc();
  embeddingCacheSize.set(size);
}

/** TODO27 §18.4: memo occupancy per strategy slot (tier 1 + tier 2). */
const strategyMemoSize = gauge({
  name: 'senars_strategy_memo_size',
  help: 'Memoized strategy instances held per slot, bounded by the registry limit',
  labelNames: ['strategy'] as const,
});

/** A full-but-bounded memo is a signal the status surface should not infer. */
export function recordStrategyMemoSize(strategy: string, size: number): void {
  strategyMemoSize.set({ strategy }, size);
}

// ─── Cognitive State (O1: Prometheus /metrics exposes cognitive state) ───────

const beliefCount = gauge({
  name: 'senars_cognitive_beliefs_total',
  help: 'Total number of beliefs in working memory',
  labelNames: [] as const,
});

const goalCount = gauge({
  name: 'senars_cognitive_goals_total',
  help: 'Total number of active goals',
  labelNames: [] as const,
});

const driveLevel = gauge({
  name: 'senars_cognitive_drive_level',
  help: 'Current drive intensity (0..1)',
  labelNames: ['drive'] as const,
});

const focusWeight = gauge({
  name: 'senars_cognitive_focus_weight',
  help: 'Current focus weight allocation (0..1)',
  labelNames: ['focus_id'] as const,
});

const activeCycles = gauge({
  name: 'senars_cognitive_cycles_active',
  help: 'Number of active reasoning cycles',
  labelNames: [] as const,
});

const activeTasks = gauge({
  name: 'senars_cognitive_tasks_active',
  help: 'Number of active tasks in focus',
  labelNames: ['focus_id'] as const,
});

/** Update cognitive state metrics. Call periodically from the main loop. */
export function updateCognitiveStateMetrics(state: {
  beliefCount: number;
  goalCount: number;
  drives: Record<string, number>; // e.g., { competence: 0.7, coherence: 0.5, ... }
  focusWeights: Record<string, number>; // focusId -> weight
  activeCycles: number;
  activeTasks: Record<string, number>; // focusId -> count
}): void {
  beliefCount.set({} as any, state.beliefCount);
  goalCount.set({} as any, state.goalCount);
  for (const [drive, level] of Object.entries(state.drives)) {
    driveLevel.set({ drive }, clamp01(level));
  }
  for (const [focusId, weight] of Object.entries(state.focusWeights)) {
    focusWeight.set({ focus_id: focusId }, clamp01(weight));
  }
  activeCycles.set({} as any, state.activeCycles);
  for (const [focusId, count] of Object.entries(state.activeTasks)) {
    activeTasks.set({ focus_id: focusId }, count);
  }
}

// Export metrics in Prometheus format
export async function getMetricsAsText(): Promise<string> {
  return prometheusRegistry.metrics();
}

export async function getMetricsAsJson(): Promise<Record<string, unknown>> {
  const metrics = await prometheusRegistry.getMetricsAsJSON();
  return metrics.reduce(
    (acc, metric) => {
      acc[metric.name] = metric.values;
      return acc;
    },
    {} as Record<string, unknown>
  );
}
