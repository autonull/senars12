#!/usr/bin/env tsx
/**
 * Fit J runner (TODO15 §2.5/S4.5) — train heads on the train split, score
 * the frozen eval set, publish the matrix honestly to docs/fit-j/results.json.
 *
 * The eval set is frozen at first generation (`docs/fit-j/eval-set.jsonl`):
 * later runs verify its digest against the seeded generator and refuse on
 * drift. Baselines (seeded random, untrained incumbent) are computed on the
 * same rows and reported gate-free — only the pre-registered trained-fit
 * expectations gate the exit code.
 *
 * Run: pnpm fit_j
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT } from './lib/core/root.ts';
import {
  FIT_J_EXPECTATIONS,
  FIT_J_SEED,
  evalSetDigest,
  fitRubric,
  generateEvalRows,
  type FitJRow,
} from '../src/lm/system-one/fit-j.ts';

const EVAL_PATH = join(ROOT, 'docs', 'fit-j', 'eval-set.jsonl');
const RESULTS_PATH = join(ROOT, 'docs', 'fit-j', 'results.json');

function loadOrFreezeEvalSet(): FitJRow[] {
  const generated = generateEvalRows(FIT_J_SEED);
  if (!existsSync(EVAL_PATH)) {
    mkdirSync(join(ROOT, 'docs', 'fit-j'), { recursive: true });
    writeFileSync(EVAL_PATH, generated.map((r) => JSON.stringify(r)).join('\n') + '\n');
    console.log(`fit-j: froze eval set (${generated.length} rows, digest ${evalSetDigest(generated).slice(0, 12)})`);
    return generated;
  }
  const rows = readFileSync(EVAL_PATH, 'utf8')
    .split('\n')
    .filter((line) => line.trim() !== '')
    .map((line) => JSON.parse(line) as FitJRow);
  if (evalSetDigest(rows) !== evalSetDigest(generated)) {
    throw new Error('fit-j: frozen eval set drifted from the seeded generator — refusing to score a moved target');
  }
  return rows;
}

async function main(): Promise<void> {
  const rows = loadOrFreezeEvalSet();
  const trainPath = join(tmpdir(), `fit-j-train-${FIT_J_SEED}.jsonl`);
  const writeTrain = async (path: string, trainRows: readonly FitJRow[]): Promise<void> => {
    writeFileSync(path, trainRows.map((r) => JSON.stringify(r)).join('\n') + '\n');
  };

  const cells = [];
  for (const rubric of ['reflex_value', 'groundedness']) {
    cells.push(await fitRubric(rows, rubric, trainPath, writeTrain));
  }

  const results = {
    seed: FIT_J_SEED,
    evalDigest: evalSetDigest(rows),
    expectations: FIT_J_EXPECTATIONS,
    cells,
  };
  mkdirSync(join(ROOT, 'docs', 'fit-j'), { recursive: true });
  writeFileSync(RESULTS_PATH, JSON.stringify(results, null, 2) + '\n');

  console.log('Fit J matrix (pre-registered expectations in docs/fit-j/README.md):');
  for (const cell of cells) {
    console.log(
      `  [${cell.passed ? 'PASS' : 'FAIL'}] ${cell.rubric}: corr=${cell.trainedCorr.toFixed(3)} acc=${cell.trainedAccuracy.toFixed(3)} ` +
        `incumbentAcc=${cell.incumbentAccuracy.toFixed(3)} randomCorr=${cell.randomCorr.toFixed(3)} ` +
        `negDev=${cell.negativeMeanAbsDeviation.toFixed(3)} evalRows=${cell.evalRows}`
    );
  }
  console.log(`results: docs/fit-j/results.json (eval digest ${results.evalDigest.slice(0, 12)})`);
  if (!cells.every((c) => c.passed)) process.exit(1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
