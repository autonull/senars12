#!/usr/bin/env tsx
/**
 * Offline gate-corpus evaluation (TODO20 item 3 calibration programme,
 * step b): score deterministic support-entailment and the raw gate-score
 * threshold against outcome-labelled corpus rows harvested from battery
 * runs, plus the S31 probe seed (`benchmarks/gate-calibration.json`).
 * Evidence only — a learned head re-enters the live gate only if a future
 * refit beats the entailment baseline held-out; this script measures.
 *
 *   pnpm exec tsx --tsconfig tsconfig.root.json scripts/gate-corpus-eval.ts
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { narrationEntailedBySupport } from '@senars/agent/phases';
import type { GateCorpusRow } from '@senars/observe/run';
import { ROOT } from './lib/core/root.ts';

const benchDir = join(ROOT, 'benchmarks');
const corpusFiles = existsSync(benchDir)
  ? readdirSync(benchDir).filter((f) => /^gate-corpus-.+\.json$/.test(f) && f !== 'gate-corpus-eval.json')
  : [];
const rows: GateCorpusRow[] = corpusFiles.flatMap((f) =>
  (JSON.parse(readFileSync(join(benchDir, f), 'utf8')) as { rows?: GateCorpusRow[] }).rows ?? []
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

const score = (pairs: readonly { pred: boolean; actual: boolean }[]) => ({
  correct: pairs.filter((p) => p.pred === p.actual).length,
  total: pairs.length,
  accuracy: pairs.length ? pairs.filter((p) => p.pred === p.actual).length / pairs.length : null,
});

const labelled = rows.filter((r) => r.label !== 'unknown');
const corpus = {
  files: corpusFiles,
  rows: rows.length,
  labelled: labelled.length,
  byLabel: {
    supported: rows.filter((r) => r.label === 'supported').length,
    unsupported: rows.filter((r) => r.label === 'unsupported').length,
    unknown: rows.filter((r) => r.label === 'unknown').length,
  },
  entailment: score(
    labelled.map((r) => ({
      pred: narrationEntailedBySupport(r.narration, r.support),
      actual: r.label === 'supported',
    }))
  ),
  // Headline metric: rows whose support is the surfaced live string.
  // Transcript-reconstructed support (pre-surfacing harvests) under-captures
  // episodic/tool evidence and skews entailment to false.
  entailmentSurfaced: score(
    labelled
      .filter((r) => r.supportSource === 'surfaced')
      .map((r) => ({
        pred: narrationEntailedBySupport(r.narration, r.support),
        actual: r.label === 'supported',
      }))
  ),
  gateScoreThreshold: score(
    labelled
      .filter((r) => r.gateScore !== null)
      .map((r) => ({ pred: (r.gateScore ?? 0) >= 0.7, actual: r.label === 'supported' }))
  ),
};

/** Per-class entailment recall + balanced accuracy (unsupported rows are synthetic twins). */
const entailmentByClass = (pool: readonly GateCorpusRow[]) => {
  const supported = pool.filter((r) => r.label === 'supported');
  const unsupported = pool.filter((r) => r.label === 'unsupported');
  const recall = (rs: GateCorpusRow[], predSupported: boolean): number | null =>
    rs.length
      ? rs.filter((r) => narrationEntailedBySupport(r.narration, r.support) === predSupported)
          .length / rs.length
      : null;
  const supportedRecall = recall(supported, true);
  const unsupportedRecall = recall(unsupported, false);
  return {
    supported: { total: supported.length, recall: supportedRecall },
    unsupported: { total: unsupported.length, recall: unsupportedRecall },
    balancedAccuracy:
      supportedRecall !== null && unsupportedRecall !== null
        ? (supportedRecall + unsupportedRecall) / 2
        : null,
  };
};

const seed = {
  rows: seedRows.length,
  bareThreshold: score(seedRows.map((r) => ({ pred: r.bare >= 0.7, actual: r.label === 'correct' }))),
  entailment: score(
    seedRows.map((r) => ({
      pred: narrationEntailedBySupport(r.text, r.support ?? ''),
      actual: r.label === 'correct',
    }))
  ),
  supportInContextThreshold: score(
    seedRows
      .filter((r) => r.supported !== null)
      .map((r) => ({ pred: (r.supported ?? 0) >= 0.7, actual: r.label === 'correct' }))
  ),
};

const report = {
  generatedAt: new Date().toISOString(),
  corpus,
  corpusEntailmentByClass: {
    all: entailmentByClass(labelled),
    surfaced: entailmentByClass(labelled.filter((r) => r.supportSource === 'surfaced')),
  },
  seed,
};
const out = join(benchDir, 'gate-corpus-eval.json');
writeFileSync(out, `${JSON.stringify(report, null, 2)}\n`);
const fmt = (name: string, m: { correct: number; total: number; accuracy: number | null }) =>
  `${name}: ${m.correct}/${m.total}${m.accuracy !== null ? ` (${Math.round(m.accuracy * 100)}%)` : ''}`;
console.log(`gate-corpus: ${corpus.rows} rows (${corpusFiles.join(', ') || 'none'})`);
console.log(fmt('corpus entailment', corpus.entailment));
console.log(fmt('corpus entailment (surfaced support)', corpus.entailmentSurfaced));
console.log(fmt('corpus gate>=0.7', corpus.gateScoreThreshold));
for (const [scope, m] of Object.entries(report.corpusEntailmentByClass)) {
  const pct = (v: number | null) => (v !== null ? ` (${Math.round(v * 100)}%)` : '');
  console.log(
    `corpus entailment balanced (${scope}): supported recall ${m.supported.total}${pct(m.supported.recall)}, unsupported recall ${m.unsupported.total}${pct(m.unsupported.recall)}, balanced${pct(m.balancedAccuracy)}`
  );
}
console.log(fmt('seed bare>=0.7', seed.bareThreshold));
console.log(fmt('seed entailment', seed.entailment));
console.log(fmt('seed support>=0.7', seed.supportInContextThreshold));
console.log(`gate-corpus-eval: report -> ${out}`);
