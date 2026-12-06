import { Counter, Gauge, Histogram } from '@prometheus-io/client';
import { prometheusRegistry } from '@senars/metrics/prometheus';

/**
 * Observe-specific metrics for the observation system.
 * These track verdicts, findings, durations, and other observation outcomes.
 */

// Verdict metrics
export const observeVerdictsTotal = new Counter({
  name: 'senars_observe_verdicts_total',
  help: 'Total observation verdicts by program and outcome',
  labelNames: ['program', 'verdict'] as const,
});

prometheusRegistry.registerMetric(observeVerdictsTotal);

// Finding metrics
export const observeFindingsTotal = new Counter({
  name: 'senars_observe_findings_total',
  help: 'Total findings by program, kind, and severity',
  labelNames: ['program', 'kind', 'severity'] as const,
});

prometheusRegistry.registerMetric(observeFindingsTotal);

// Run duration metrics
export const observeRunDurationMs = new Histogram({
  name: 'senars_observe_run_duration_ms',
  help: 'Duration of observe runs in milliseconds',
  labelNames: ['program', 'lane'] as const,
  buckets: [100, 500, 1000, 2000, 5000, 10000, 30000, 60000],
});

prometheusRegistry.registerMetric(observeRunDurationMs);

// Check duration metrics
export const observeCheckDurationMs = new Histogram({
  name: 'senars_observe_check_duration_ms',
  help: 'Duration of individual checks in milliseconds',
  labelNames: ['program', 'check_kind'] as const,
  buckets: [1, 5, 10, 25, 50, 100, 250, 500, 1000],
});

prometheusRegistry.registerMetric(observeCheckDurationMs);

// Repair metrics
export const observeRepairsTotal = new Counter({
  name: 'senars_observe_repairs_total',
  help: 'Total repair tasks by program and risk tier',
  labelNames: ['program', 'risk_tier', 'status'] as const,
});

prometheusRegistry.registerMetric(observeRepairsTotal);

export const observeRepairDurationMs = new Histogram({
  name: 'senars_observe_repair_duration_ms',
  help: 'Duration of repair validation in milliseconds',
  labelNames: ['program', 'risk_tier'] as const,
  buckets: [1000, 5000, 10000, 30000, 60000, 120000, 300000],
});

prometheusRegistry.registerMetric(observeRepairDurationMs);

// Bundle metrics
export const observeBundleSizeBytes = new Gauge({
  name: 'senars_observe_bundle_size_bytes',
  help: 'Size of observation bundles in bytes',
  labelNames: ['program'] as const,
});

prometheusRegistry.registerMetric(observeBundleSizeBytes);

export const observeEventCount = new Gauge({
  name: 'senars_observe_event_count',
  help: 'Number of events captured in a run',
  labelNames: ['program', 'event_type'] as const,
});

prometheusRegistry.registerMetric(observeEventCount);

/**
 * Record a verdict outcome
 */
export function recordVerdict(
  program: string,
  verdict: 'pass' | 'warn' | 'fail' | 'uncertain'
): void {
  observeVerdictsTotal.inc({ program, verdict });
}

/**
 * Record a finding
 */
export function recordFinding(
  program: string,
  kind: string,
  severity: 'info' | 'warn' | 'fail' | 'uncertain'
): void {
  observeFindingsTotal.inc({ program, kind, severity });
}

/**
 * Record run duration
 */
export function recordRunDuration(
  program: string,
  lane: 'hermetic' | 'live',
  durationMs: number
): void {
  observeRunDurationMs.observe({ program, lane }, durationMs);
}

/**
 * Record check duration
 */
export function recordCheckDuration(program: string, checkKind: string, durationMs: number): void {
  observeCheckDurationMs.observe({ program, check_kind: checkKind }, durationMs);
}

/**
 * Record repair task
 */
export function recordRepair(
  program: string,
  riskTier: 'low' | 'medium' | 'high',
  status: 'pending' | 'running' | 'validated' | 'promoted' | 'rejected'
): void {
  observeRepairsTotal.inc({ program, risk_tier: riskTier, status });
}

/**
 * Record repair duration
 */
export function recordRepairDuration(
  program: string,
  riskTier: 'low' | 'medium' | 'high',
  durationMs: number
): void {
  observeRepairDurationMs.observe({ program, risk_tier: riskTier }, durationMs);
}

/**
 * Record bundle size
 */
export function recordBundleSize(program: string, bytes: number): void {
  observeBundleSizeBytes.set({ program }, bytes);
}

/**
 * Record event count
 */
export function recordEventCount(program: string, eventType: string, count: number): void {
  observeEventCount.set({ program, event_type: eventType }, count);
}
