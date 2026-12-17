#!/usr/bin/env tsx
/**
 * Tier 1 paired A/B (TODO27 §4): the persisted Stage B head
 * (`.reports/arcade-heads/reward-app-v1`, 384-dim EC-2 features) loaded via
 * `loadHeadArtifacts`, scored on the frozen application eval rows, against
 * the prior-mean baseline. Reports Brier + ECE for both arms and candidate
 * score latency (p50/p95). No feature mapping is invented: rows are scored
 * in the exact feature space the head was trained on.
 *
 * Kill rule (TODO27 §4): candidate Brier regresses >= 0.02 vs baseline, or
 * ECE worsens materially => keep offline (exit 1).
 *
 * Usage: pnpm exec tsx --tsconfig tsconfig.root.json scripts/reward-app-ab.ts
 */
import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import { loadHeadArtifacts } from '@senars/lm/system-one/head-artifacts.js';
import { evalMetrics, loadEvalSet } from '@senars/lm/system-one/eval-set.js';
import { ROOT } from './lib/core/root.ts';

const ARTIFACT_DIR = join(ROOT, '.reports/arcade-heads/reward-app-v1');
const FROZEN_EVAL = join(ROOT, '.reports/training/frozen-eval-application.json');
const OUT = join(ROOT, '.reports/training/reward-app-ab.json');

const percentile = (sorted: readonly number[], p: number): number =>
  sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))] ?? 0;

async function main(): Promise<void> {
  const head = await loadHeadArtifacts(ARTIFACT_DIR);
  console.log(`loaded head ${head.modelDigest}`);

  const evalSet = await loadEvalSet(FROZEN_EVAL);
  const featuresPath = FROZEN_EVAL.replace('.json', '-features.json');
  const features = (JSON.parse(await fs.readFile(featuresPath, 'utf-8')) as { features: number[][] }).features;
  if (features.length !== evalSet.rows.length) {
    throw new Error(`features/rows mismatch: ${features.length} vs ${evalSet.rows.length}`);
  }
  const prior = evalSet.rows.reduce((a, r) => a + r.observed, 0) / evalSet.rows.length;

  const latencies: number[] = [];
  const candidateRows = evalSet.rows.map((row, i) => {
    const t0 = performance.now();
    const predicted = head.score(new Float32Array(features[i]!), 'pull_arm_0');
    latencies.push(performance.now() - t0);
    return { ...row, predicted };
  });
  const baselineRows = evalSet.rows.map((row) => ({ ...row, predicted: prior }));

  const candidate = evalMetrics(candidateRows);
  const baseline = evalMetrics(baselineRows);
  latencies.sort((a, b) => a - b);
  const latency = {
    p50Ms: percentile(latencies, 0.5),
    p95Ms: percentile(latencies, 0.95),
    maxMs: latencies[latencies.length - 1] ?? 0,
  };
  const brierDelta = candidate.brier - baseline.brier;
  const eceDelta = candidate.ece - baseline.ece;
  const killed = brierDelta >= 0.02 || eceDelta > 0.05;

  const report = { artifactDigest: head.modelDigest, count: candidate.count, prior, candidate, baseline, brierDelta, eceDelta, latencyMs: latency, verdict: killed ? 'KEEP_OFFLINE' : 'PASS' };
  console.log(JSON.stringify(report, null, 2));
  await fs.writeFile(OUT, JSON.stringify(report, null, 2) + '\n');
  console.log(`report written: ${OUT}`);
  if (killed) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(2);
});
