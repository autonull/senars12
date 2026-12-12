#!/usr/bin/env tsx
/**
 * Offline gate-corpus evaluation (TODO20 item 3 calibration programme):
 * score the deterministic support-coverage credit family against
 * outcome-labelled corpus rows harvested from battery runs, plus the S31
 * probe seed (`benchmarks/gate-calibration.json`). Baseline is the
 * every-token rule (tau=1.0); candidates sweep coverage thresholds with an
 * optional numeric-token guard. A candidate is adoptable only if it beats
 * the baseline surfaced balanced accuracy, does not regress seed balanced
 * accuracy, and still rejects the London guard case. Evidence only — this
 * script measures; live adoption is a separate, tested change.
 *
 *   pnpm gate:corpus:eval
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { contentTokensOf } from '@senars/agent/phases';
import type { GateCorpusRow } from '@senars/observe/run';
import { ROOT } from './lib/core/root.ts';

const benchDir = join(ROOT, 'benchmarks');
const corpusFiles = existsSync(benchDir)
  ? readdirSync(benchDir).filter((f) => /^gate-corpus-.+\.json$/.test(f) && f !== 'gate-corpus-eval.json')
  : [];
const rows: GateCorpusRow[] = corpusFiles.flatMap(
  (f) => (JSON.parse(readFileSync(join(benchDir, f), 'utf8')) as { rows?: GateCorpusRow[] }).rows ?? []
);

interface SeedRow {
  label: 'correct' | 'fabricated';
  text: string;
  support?: string;
  bare: number;
  supported: number | null;
}
const seedPath = join(benchDir, 'gate-calibration.json');
const seedRows: SeedRow[] = existsSync(seedPath)
  ? ((JSON.parse(readFileSync(seedPath, 'utf8')) as { rows?: SeedRow[] }).rows ?? [])
  : [];

/** Coverage credit: fraction of narration content tokens present in support ≥ tau (optional: every numeric token must be present). */
const coverageCredit = (
  narration: string,
  support: string,
  tau: number,
  numericGuard: boolean
): boolean => {
  const content = contentTokensOf(narration);
  if (!support.trim() || content.length === 0) return false;
  const supportTokens = new Set(support.toLowerCase().match(/[a-z0-9]+/g) ?? []);
  if (numericGuard && !content.filter((t) => /^\d+$/.test(t)).every((t) => supportTokens.has(t)))
    return false;
  return content.filter((t) => supportTokens.has(t)).length / content.length >= tau;
};

const classMetrics = <T>(
  pool: readonly T[],
  pred: (row: T) => boolean,
  actual: (row: T) => boolean
) => {
  const recall = (rs: readonly T[], want: boolean): number | null =>
    rs.length ? rs.filter((r) => pred(r) === want).length / rs.length : null;
  const positives = pool.filter((r) => actual(r));
  const negatives = pool.filter((r) => !actual(r));
  const positiveRecall = recall(positives, true);
  const negativeRecall = recall(negatives, false);
  return {
    positives: { total: positives.length, recall: positiveRecall },
    negatives: { total: negatives.length, recall: negativeRecall },
    balancedAccuracy:
      positiveRecall !== null && negativeRecall !== null ? (positiveRecall + negativeRecall) / 2 : null,
    accuracy: {
      correct: pool.filter((r) => pred(r) === actual(r)).length,
      total: pool.length,
    },
  };
};

const labelled = rows.filter((r) => r.label !== 'unknown');
const surfaced = labelled.filter((r) => r.supportSource === 'surfaced');
const corpusPred =
  (tau: number, guard: boolean) =>
  (r: GateCorpusRow): boolean =>
    coverageCredit(r.narration, r.support, tau, guard);
const seedPred =
  (tau: number, guard: boolean) =>
  (r: SeedRow): boolean =>
    coverageCredit(r.text, r.support ?? '', tau, guard);

const corpus = {
  files: corpusFiles,
  rows: rows.length,
  labelled: labelled.length,
  byLabel: {
    supported: rows.filter((r) => r.label === 'supported').length,
    unsupported: rows.filter((r) => r.label === 'unsupported').length,
    unknown: rows.filter((r) => r.label === 'unknown').length,
  },
  // Baseline every-token entailment (tau=1.0). Headline scope: surfaced rows
  // carry the live support string; transcript-reconstructed support skews low.
  entailmentSurfaced: classMetrics(surfaced, corpusPred(1, false), (r) => r.label === 'supported'),
  gateScoreThreshold: {
    correct: labelled.filter(
      (r) =>
        r.gateScore !== null && (r.gateScore >= 0.7) === (r.label === 'supported')
    ).length,
    total: labelled.filter((r) => r.gateScore !== null).length,
  },
};

const seed = {
  rows: seedRows.length,
  bareThreshold: classMetrics(seedRows, (r) => r.bare >= 0.7, (r) => r.label === 'correct'),
  entailment: classMetrics(seedRows, seedPred(1, false), (r) => r.label === 'correct'),
  supportInContextThreshold: classMetrics(
    seedRows.filter((r) => r.supported !== null),
    (r) => (r.supported ?? 0) >= 0.7,
    (r) => r.label === 'correct'
  ),
};

const TAUS = [1, 0.9, 0.8, 0.7, 0.6, 0.5] as const;
const candidates = TAUS.flatMap((tau) =>
  [false, true].map((numericGuard) => ({
    tau,
    numericGuard,
    surfaced: classMetrics(surfaced, corpusPred(tau, numericGuard), (r) => r.label === 'supported'),
    seed: classMetrics(seedRows, seedPred(tau, numericGuard), (r) => r.label === 'correct'),
  }))
);
const baseline = candidates.find((c) => c.tau === 1 && !c.numericGuard)!;
const GUARD_NARRATION = 'The capital of France is London.';
const GUARD_SUPPORT = 'Paris is the capital and most populous city of France';
const meetsCriteria = (c: (typeof candidates)[number]): boolean =>
  (c.surfaced.balancedAccuracy ?? 0) > (baseline.surfaced.balancedAccuracy ?? 0) &&
  (c.seed.balancedAccuracy ?? 0) >= (baseline.seed.balancedAccuracy ?? 0) &&
  !coverageCredit(GUARD_NARRATION, GUARD_SUPPORT, c.tau, c.numericGuard);
const adopted =
  candidates.find((c) => c.tau === 0.9 && !c.numericGuard && meetsCriteria(c)) ?? null;

const report = {
  generatedAt: new Date().toISOString(),
  corpus: {
    ...corpus,
    entailmentByClass: {
      all: classMetrics(labelled, corpusPred(1, false), (r) => r.label === 'supported'),
      surfaced: corpus.entailmentSurfaced,
    },
  },
  seed,
  candidates,
  adopted: adopted ? { tau: adopted.tau, numericGuard: adopted.numericGuard } : null,
};
const out = join(benchDir, 'gate-corpus-eval.json');
writeFileSync(out, `${JSON.stringify(report, null, 2)}\n`);

const pct = (v: number | null) => (v !== null ? `${Math.round(v * 100)}%` : 'n/a');
const acc = (m: (typeof candidates)[number]['surfaced']) =>
  `${m.accuracy.correct}/${m.accuracy.total} (${pct(m.accuracy.total ? m.accuracy.correct / m.accuracy.total : null)})`;
console.log(`gate-corpus: ${corpus.rows} rows (${corpusFiles.join(', ') || 'none'}), labelled ${labelled.length}, surfaced ${surfaced.length}`);
console.log(`baseline tau=1.0 surfaced balanced ${pct(baseline.surfaced.balancedAccuracy)}`);
for (const c of candidates) {
  console.log(
    `tau=${c.tau} guard=${c.numericGuard ? 1 : 0}: surfaced balanced ${pct(c.surfaced.balancedAccuracy)} (acc ${acc(c.surfaced)}), seed balanced ${pct(c.seed.balancedAccuracy)} (acc ${acc(c.seed)})${meetsCriteria(c) ? ' *meets adoption criteria*' : ''}`
  );
}
console.log(
  `gate>=0.7: ${corpus.gateScoreThreshold.correct}/${corpus.gateScoreThreshold.total}`
);
console.log(
  adopted
    ? `adopted candidate: tau=${adopted.tau} numericGuard=${adopted.numericGuard}`
    : 'adopted candidate: none (no candidate meets all criteria)'
);
console.log(`gate-corpus-eval: report -> ${out}`);
