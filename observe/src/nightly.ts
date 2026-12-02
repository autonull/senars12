/**
 * Nightly baseline model. A sample is one program run at one seed; a report is
 * the set of samples captured together. Comparison is pure so the CI gate can
 * be tested without running the engine.
 */
export interface NightlySample {
  program: string;
  seed: number;
  runId: string;
  digest: string;
  verdict: string;
  findings: number;
  durationMs: number;
  events: number;
  eventsPerSecond: number;
  marksPerSecond: number;
}

export interface NightlyReport {
  capturedAt: string;
  gitSha: string;
  samples: NightlySample[];
}

export type RegressionKind = 'digest' | 'verdict' | 'latency' | 'throughput';

export interface NightlyRegression {
  program: string;
  seed: number;
  kind: RegressionKind;
  detail: string;
}

const SEVERITY: Record<string, number> = { pass: 0, warn: 1, uncertain: 1, fail: 2 };
const key = (sample: NightlySample): string => `${sample.program}:${sample.seed}`;
const ratio = (current: number, baseline: number): number =>
  baseline === 0 ? (current === 0 ? 0 : Number.POSITIVE_INFINITY) : (current - baseline) / baseline;

export function compareNightly(
  baseline: NightlyReport,
  current: NightlyReport,
  threshold = 0.25
): NightlyRegression[] {
  const previous = new Map(baseline.samples.map((sample) => [key(sample), sample]));
  const regressions: NightlyRegression[] = [];

  for (const sample of current.samples) {
    const before = previous.get(key(sample));
    if (!before) continue;
    const add = (kind: RegressionKind, detail: string) =>
      regressions.push({ program: sample.program, seed: sample.seed, kind, detail });

    if (before.digest !== sample.digest) {
      add('digest', `event digest ${before.digest.slice(0, 12)} -> ${sample.digest.slice(0, 12)}`);
    }
    if ((SEVERITY[sample.verdict] ?? 2) > (SEVERITY[before.verdict] ?? 2)) {
      add('verdict', `${before.verdict} -> ${sample.verdict}`);
    }
    if (ratio(sample.durationMs, before.durationMs) > threshold) {
      add('latency', `${before.durationMs}ms -> ${sample.durationMs}ms`);
    }
    if (ratio(before.eventsPerSecond, sample.eventsPerSecond) > threshold) {
      add(
        'throughput',
        `${before.eventsPerSecond.toFixed(1)} -> ${sample.eventsPerSecond.toFixed(1)} events/s`
      );
    }
  }

  return regressions;
}

export function renderNightlyReport(
  report: NightlyReport,
  regressions: readonly NightlyRegression[]
): string {
  const lines = [
    `Nightly observe: ${report.samples.length} samples @ ${report.gitSha}`,
    `Captured: ${report.capturedAt}`,
  ];
  if (regressions.length === 0) {
    lines.push('No regressions against the baseline.');
    return lines.join('\n');
  }
  lines.push(`${regressions.length} regression(s):`);
  for (const regression of regressions) {
    lines.push(
      `  ${regression.program} seed ${regression.seed} · ${regression.kind}: ${regression.detail}`
    );
  }
  return lines.join('\n');
}
