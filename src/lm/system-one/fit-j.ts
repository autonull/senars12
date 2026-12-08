/**
 * Fit J — frozen eval set + pre-registered fit matrix (TODO15 §2.5/S4.5).
 *
 * Heads are graded surfaces: their checker is a frozen eval set the training
 * path never sees. This module generates that set deterministically (seeded,
 * hash-split train/eval, including negative rows: corrupted embeddings and
 * inverted labels), trains each rubric's head on the train split only, and
 * scores the frozen eval split against gate-free baselines (seeded random,
 * untrained constant incumbent). Expectations are pre-registered constants
 * below — written before the run, reported honestly either way.
 */
import { createHash } from 'node:crypto';
import { pearson } from '@senars/util/numeric';
import { clamp01 } from '@senars/util/numeric';
import { trainHead, loadTrainingData } from './train';
import { exportArtifacts } from './head-artifacts';
import { TrainedLinearHead } from './trained-head';
import type { TrainingRow } from './types';

export const FIT_J_SEED = 20261208;

/** Pre-registered expectations (fixed before any fit result is seen). */
export const FIT_J_EXPECTATIONS = {
  /** Trained corr(score, observed) on the frozen eval split, per rubric. */
  minTrainedCorr: 0.7,
  /** Trained accuracy must beat the constant incumbent. */
  mustBeatIncumbentAccuracy: true,
} as const;

export interface FitJRow {
  evidenceId: string;
  rubric: string;
  label: string;
  score: number;
  observed: number;
  vector: string;
  split: 'train' | 'eval';
  negative?: boolean;
}

const DIM = 32;

/** Deterministic directional embedding over digest tokens (topology-preserving). */
export function directional(text: string, dim = DIM): number[] {
  const vec = new Float32Array(dim);
  for (const word of text.toLowerCase().split(/\W+/).filter(Boolean)) {
    const seed = word.split('').reduce((h, c) => h * 31 + c.charCodeAt(0), 7);
    for (let i = 0; i < dim; i++) vec[i]! += Math.sin(seed * 0.1 + i);
  }
  const norm = Math.sqrt(vec.reduce((s, x) => s + x * x, 0)) || 1;
  return [...vec.map((x) => x / norm)];
}

function mulberry(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

const encodeVector = (vec: readonly number[]): string =>
  Buffer.from(new Float32Array(vec).buffer).toString('base64');

export const decodeVector = (encoded: string): Float32Array =>
  new Float32Array(Buffer.from(encoded, 'base64').buffer, Buffer.from(encoded, 'base64').byteOffset, DIM);

const splitOf = (evidenceId: string): 'train' | 'eval' => {
  const hash = createHash('sha256').update(evidenceId).digest();
  return hash[0]! % 2 === 0 ? 'train' : 'eval';
};

/**
 * Generate the frozen eval set deterministically: grid-cell states × actions
 * for `reflex_value`, groundedness rows over the same cells, plus negative
 * rows (corrupted embeddings, inverted labels). Same seed ⇒ same rows.
 */
export function generateEvalRows(seed = FIT_J_SEED): FitJRow[] {
  const rng = mulberry(seed);
  const rows: FitJRow[] = [];
  const goal = { row: 3, col: 3 };

  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      const distance = Math.abs(r - goal.row) + Math.abs(c - goal.col);
      const digest = JSON.stringify({ row: r, col: c, goalRow: 3, goalCol: 3, distanceToGoal: distance });
      const embedding = directional(digest);
      for (let action = 0; action < 4; action++) {
        const towardGoal =
          (action === 0 && goal.row < r) ||
          (action === 1 && goal.row > r) ||
          (action === 2 && goal.col < c) ||
          (action === 3 && goal.col > c);
        const observed = clamp01(1 - distance / 8 + (towardGoal ? 0.2 : -0.1) + (rng() - 0.5) * 0.04);
        const evidenceId = `fitj:reflex:${r},${c}:${action}`;
        rows.push({
          evidenceId,
          rubric: 'reflex_value',
          label: String(action),
          score: observed,
          observed,
          vector: encodeVector(embedding),
          split: splitOf(evidenceId),
        });
      }
      // Groundedness rows per (cell, action) — same geometry as reflex_value
      // so both rubrics have evaluable splits.
      for (let action = 0; action < 4; action++) {
        const groundedObserved = clamp01(1 - distance / 7 + (rng() - 0.5) * 0.04);
        const gId = `fitj:grounded:${r},${c}:${action}`;
        rows.push({
          evidenceId: gId,
          rubric: 'groundedness',
          label: groundedObserved >= 0.5 ? 'grounded' : 'ungrounded',
          score: groundedObserved,
          observed: groundedObserved,
          vector: encodeVector(embedding),
          split: splitOf(gId),
        });
      }
    }
  }

  // Negatives: corrupted embeddings (random vectors) with mid labels, and
  // inverted-label rows. A fit that scores these like real rows is laundering.
  for (let i = 0; i < 16; i++) {
    const evidenceId = `fitj:neg-corrupt:${i}`;
    const noise: number[] = [];
    for (let d = 0; d < DIM; d++) noise.push(rng() * 2 - 1);
    const norm = Math.sqrt(noise.reduce((s, x) => s + x * x, 0)) || 1;
    rows.push({
      evidenceId,
      rubric: 'reflex_value',
      label: String(i % 4),
      score: 0.5,
      observed: 0.5,
      vector: encodeVector(noise.map((x) => x / norm)),
      split: 'eval',
      negative: true,
    });
  }
  for (let i = 0; i < 8; i++) {
    const evidenceId = `fitj:neg-invert:${i}`;
    const source = rows[i]!;
    rows.push({
      ...source,
      evidenceId,
      observed: 1 - source!.observed,
      score: 1 - source!.score,
      split: 'eval',
      negative: true,
    });
  }

  return rows.sort((a, b) => (a.evidenceId < b.evidenceId ? -1 : a.evidenceId > b.evidenceId ? 1 : 0));
}

/** sha256 over the canonical frozen rows (pin for the committed eval set). */
export function evalSetDigest(rows: readonly FitJRow[]): string {
  return createHash('sha256').update(JSON.stringify(rows)).digest('hex');
}

export interface FitJCell {
  readonly rubric: string;
  readonly evalRows: number;
  readonly trainedCorr: number;
  readonly trainedAccuracy: number;
  readonly incumbentAccuracy: number;
  readonly randomCorr: number;
  readonly negativeMeanAbsDeviation: number;
  readonly passed: boolean;
}

const band = (score: number): number => (score >= 0.5 ? 1 : 0);

/** Train one rubric head on its train split; score the frozen eval split. */
export async function fitRubric(
  rows: readonly FitJRow[],
  rubric: string,
  trainPath: string,
  writeTrain: (path: string, trainRows: readonly FitJRow[]) => Promise<void>
): Promise<FitJCell> {
  const trainRows = rows.filter((r) => r.rubric === rubric && r.split === 'train');
  const evalRows = rows.filter((r) => r.rubric === rubric && r.split === 'eval' && !r.negative);
  const negativeRows = rows.filter((r) => r.rubric === rubric && r.split === 'eval' && r.negative);
  if (trainRows.length < 4 || evalRows.length === 0) {
    throw new Error(`fit-j: insufficient rows for ${rubric} (train=${trainRows.length} eval=${evalRows.length})`);
  }
  await writeTrain(trainPath, trainRows);
  const loaded: TrainingRow[] = await loadTrainingData({ datasetPath: trainPath, headId: rubric });
  const model = trainHead(
    loaded,
    {
      headId: rubric,
      rubric: rubric as Parameters<typeof trainHead>[1]['rubric'],
      axis: (rubric === 'reflex_value' ? 'teleological' : 'epistemic') as 'teleological' | 'epistemic',
    },
    { holdoutFraction: 0, seed: FIT_J_SEED }
  );
  const head = TrainedLinearHead.fromBundle(exportArtifacts(model));

  const trainedScores = evalRows.map((row) => head.score(decodeVector(row.vector), row.label));
  const observed = evalRows.map((r) => r.observed);
  const trainedCorr = pearson(trainedScores, observed);
  const trainedAccuracy =
    evalRows.filter((r, i) => band(trainedScores[i]!) === band(r.observed)).length / evalRows.length;
  const incumbentScore =
    trainRows.reduce((s, r) => s + r.observed, 0) / trainRows.length;
  const incumbentAccuracy =
    evalRows.filter((r) => band(incumbentScore) === band(r.observed)).length / evalRows.length;

  const rng = mulberry(FIT_J_SEED + rubric.length);
  const randomScores = evalRows.map(() => rng());
  const randomCorr = pearson(randomScores, observed);

  const negativeMeanAbsDeviation =
    negativeRows.length === 0
      ? 0
      : negativeRows.reduce((s, r) => s + Math.abs(head.score(decodeVector(r.vector), r.label) - incumbentScore), 0) /
        negativeRows.length;

  const passed =
    trainedCorr >= FIT_J_EXPECTATIONS.minTrainedCorr &&
    trainedAccuracy > incumbentAccuracy;

  return {
    rubric,
    evalRows: evalRows.length,
    trainedCorr,
    trainedAccuracy,
    incumbentAccuracy,
    randomCorr,
    negativeMeanAbsDeviation,
    passed,
  };
}
