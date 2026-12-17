#!/usr/bin/env tsx
/**
 * Manifold reward head v1 (docs/evidence/manifold-reward-head-proposal.md):
 * collect per-action decision features from a live ManifoldRLAgent on
 * GridWorld (taken-action bandit feedback), train the 8-dim combiner with
 * TfRewardBackend, persist the Tier 1 artifact bundle, evaluate on held-out
 * episodes vs the incumbent raw-value baseline, and run a paired reward A/B
 * with the head wired opt-in vs off. Kill rule: candidate Brier >= baseline
 * + 0.02 or ECE worse by > 0.05 => KEEP_OFFLINE (exit 1).
 *
 * Usage: pnpm exec tsx --tsconfig tsconfig.root.json scripts/manifold-reward-head-ab.ts
 */
import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import type { ReasoningBudget } from '@senars/budget';
import { GridWorldGame } from '@senars/game/impls/GridWorldGame.js';
import type { GridWorldState } from '@senars/game/impls/GridWorldGame.js';
import { loadHeadArtifacts } from '@senars/lm/system-one/head-artifacts.js';
import { evalMetrics } from '@senars/lm/system-one/eval-set.js';
import { EmbeddingCache } from '@senars/lm/system-one/embedding-cache.js';
import { createManifold } from '@senars/lm/system-one/manifold.js';
import {
  ManifoldRLAgent,
  type LabeledDecisionRow,
} from '@senars/lm/system-one/manifold-rl-agent.js';
import { TfRewardBackend, datasetDigestOf, type RewardRow } from '@senars/lm/system-one/training-seam.js';
import { MockEmbeddingGenerator } from '@senars/memory/index.js';
import { QLearning } from '@senars/rl/index.js';
import type { JudgmentHead } from '@senars/lm/system-one/types.js';
import { sha256Prefixed } from '@senars/util/hash.js';
import { SeededRNG } from '@senars/util/random.js';
import { ROOT } from './lib/core/root.ts';

const GRID = ['S...', '.#..', '..#.', '...G'];
const GOAL = { row: 3, col: 3 };
const DELTAS = [
  { dr: -1, dc: 0 },
  { dr: 0, dc: 1 },
  { dr: 1, dc: 0 },
  { dr: 0, dc: -1 },
] as const;
const ARTIFACT_DIR = join(ROOT, '.reports/arcade-heads/manifold-reward-v1');
const OUT = join(ROOT, '.reports/training/manifold-reward-ab.json');

const budget: ReasoningBudget = {
  maxCycles: 100,
  maxDepth: 10,
  maxMemoryOps: 1000,
  maxLMCalls: 5,
  consumed: { cycles: 0, depth: 0, memoryOps: 0, llmCalls: 0 },
};

const dist = (r: number, c: number): number => Math.abs(r - GOAL.row) + Math.abs(c - GOAL.col);
const stateDigest = (s: GridWorldState): string =>
  JSON.stringify({ row: s.row, col: s.col, goalRow: s.goalRow, goalCol: s.goalCol, distanceToGoal: dist(s.row, s.col) });

const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));

interface CollectedRow {
  episode: number;
  features: number[];
  label: number;
  rawValue: number;
}

async function main(): Promise<void> {
  const cache = new EmbeddingCache({ maxSize: 1000, ttlMs: 600_000, generator: new MockEmbeddingGenerator() });
  const cells: GridWorldState[] = [];
  for (let r = 0; r < 4; r++)
    for (let c = 0; c < 4; c++) cells.push({ row: r, col: c, goalRow: 3, goalCol: 3, terminal: false });
  const centroids: Array<{ embedding: Float32Array; row: number; col: number }> = [];
  for (const cell of cells) {
    const pointer = await cache.write(stateDigest(cell));
    const embedding = cache.read(pointer);
    if (embedding) centroids.push({ embedding, row: cell.row, col: cell.col });
  }
  const nearestCell = (embedding: Float32Array): { row: number; col: number } => {
    let best = centroids[0]!;
    let bestDot = -Infinity;
    for (const c of centroids) {
      let dot = 0;
      for (let i = 0; i < embedding.length; i++) dot += embedding[i]! * c.embedding[i]!;
      if (dot > bestDot) {
        bestDot = dot;
        best = c;
      }
    }
    return best;
  };

  // Tabular-Q oracle distilled into the reflex_value head (todo16c pattern).
  const qGame = new GridWorldGame({ grid: GRID, seed: 1 });
  const qAgent = new QLearning({ alpha: 0.2, gamma: 0.99, epsilon: 0.15, seed: 7 });
  for (let ep = 0; ep < 300; ep++) qAgent.runEpisode(qGame, 30);
  const qTable = qAgent.getQTable();

  const manifold = createManifold(cache, { abstainThreshold: 0.05 });
  const oracleHead: JudgmentHead = {
    rubric: 'reflex_value',
    axis: 'teleological',
    fitted: true,
    async evaluate(embedding, query) {
      const action = Number(query.instruction.match(/action (\S+)$/)?.[1]);
      const cell = nearestCell(embedding);
      return { score: Math.max(0, qTable.get(`${cell.row},${cell.col}`)?.[action] ?? 0), abstained: false };
    },
  };
  const riskHead: JudgmentHead = {
    rubric: 'risk',
    axis: 'teleological',
    fitted: true,
    async evaluate(embedding, query) {
      const action = Number(query.instruction.match(/action (\S+)$/)?.[1]);
      const cell = nearestCell(embedding);
      const d = DELTAS[action]!;
      const nextDist = dist(cell.row + d.dr, cell.col + d.dc);
      return { score: clamp01(0.5 + 0.1 * (nextDist - dist(cell.row, cell.col))), abstained: false };
    },
  };
  const feasibilityHead: JudgmentHead = {
    rubric: 'feasibility',
    axis: 'teleological',
    fitted: true,
    async evaluate() {
      return { score: 0.95, abstained: false };
    },
  };
  manifold.registerHead(oracleHead);
  manifold.registerHead(riskHead);
  manifold.registerHead(feasibilityHead);

  // Collect taken-action rows (bandit feedback) with incumbent raw values.
  const rows: CollectedRow[] = [];
  let currentEpisode = -1;
  let pendingRow: LabeledDecisionRow | undefined;
  const collectRng = new SeededRNG(7);
  const collector = new ManifoldRLAgent({
    cache,
    manifold,
    budget,
    epsilon: 0.15,
    rng: () => collectRng.next(),
    onLabeledDecision: (row) => {
      pendingRow = row;
    },
  });
  const COLLECT_EPISODES = 80;
  for (let ep = 0; ep < COLLECT_EPISODES; ep++) {
    currentEpisode = ep;
    const game = new GridWorldGame({ grid: GRID, seed: 100 + ep });
    game.reset();
    for (let step = 0; step < 30; step++) {
      pendingRow = undefined;
      const decision = await collector.step(game);
      // TypeScript narrows pendingRow to undefined after the assignment above,
      // so we capture it in a variable before the check.
      const row = pendingRow as LabeledDecisionRow;
      if (!row) throw new Error('labeled decision row missing');
      rows.push({
        episode: currentEpisode,
        features: row.features,
        label: row.reward > 0 ? 1 : 0,
        rawValue: decision.values.get(String(decision.action)) ?? 0,
      });
      if (decision.outcome.terminal) break;
    }
  }
  const trainRows: CollectedRow[] = rows.filter((r) => r.episode % 5 !== 4);
  const holdoutRows: CollectedRow[] = rows.filter((r) => r.episode % 5 === 4);
  console.log(`collected ${rows.length} rows (train ${trainRows.length}, holdout ${holdoutRows.length}, positives ${rows.filter((r) => r.label === 1).length})`);

  // Train combiner + persist Tier 1 bundle.
  const rewardRows: RewardRow[] = trainRows.map((r, i) => ({ id: `manifold-${i}`, features: r.features, label: r.label }));
  const spec = {
    jobId: 'manifold-reward-v1-001',
    baseModel: 'random-init',
    method: 'reward' as const,
    datasetDigest: datasetDigestOf(rewardRows),
    epochs: 100,
    learningRate: 0.1,
  };
  const result = await new TfRewardBackend(rewardRows).submit(spec);
  const artifact = result.artifact as { weights: number[]; bias: number; featureDim: number; epochsRun: number; finalLoss: number };
  const weightsBuffer = Buffer.alloc(4 * artifact.featureDim + 4);
  new Float32Array(weightsBuffer.buffer, 0, artifact.featureDim).set(artifact.weights);
  weightsBuffer.writeFloatLE(artifact.bias, 4 * artifact.featureDim);
  const config = {
    headId: spec.jobId,
    rubric: 'reflex_value',
    axis: 'teleological',
    kind: 'logistic',
    embeddingDim: artifact.featureDim,
    actionFeatureDim: 0,
    gameFeatureDim: 0,
    encoder: { modelId: 'none', dimension: artifact.featureDim },
    metrics: { samples: rewardRows.length, epochs: artifact.epochsRun, trainLoss: artifact.finalLoss, holdoutLoss: artifact.finalLoss },
    mean: new Array(artifact.featureDim).fill(0),
    std: new Array(artifact.featureDim).fill(1),
    encoderDigest: 'none',
    weightsDigest: sha256Prefixed(weightsBuffer),
    modelDigest: result.artifactDigest,
  };
  await fs.mkdir(ARTIFACT_DIR, { recursive: true });
  await fs.writeFile(join(ARTIFACT_DIR, 'config.json'), JSON.stringify(config, null, 2));
  await fs.writeFile(join(ARTIFACT_DIR, 'weights.bin'), weightsBuffer);
  await fs.writeFile(join(ARTIFACT_DIR, 'MODEL_DIGEST'), result.artifactDigest);

  // Holdout eval: loaded head vs incumbent raw value (clamped probability).
  const head = await loadHeadArtifacts(ARTIFACT_DIR, result.artifactDigest);
  const candidate = evalMetrics(
    holdoutRows.map((r) => ({ headId: 'manifold', predicted: head.score(new Float32Array(r.features), '0'), observed: r.label }))
  );
  const baseline = evalMetrics(
    holdoutRows.map((r) => ({ headId: 'manifold', predicted: clamp01(r.rawValue), observed: r.label }))
  );
  const calibrationKilled =
    candidate.brier >= baseline.brier + 0.02 || candidate.ece > baseline.ece + 0.05;

  // Paired reward A/B (same episode seeds both arms).
  const abReward = async (useHead: boolean): Promise<number> => {
    const rng = new SeededRNG(99);
    const agent = new ManifoldRLAgent({
      cache,
      manifold,
      budget,
      epsilon: 0.05,
      rng: () => rng.next(),
      ...(useHead ? { rewardHead: head } : {}),
    });
    let total = 0;
    for (let ep = 0; ep < 40; ep++) total += await agent.runEpisode(new GridWorldGame({ grid: GRID, seed: 200 + ep }), 30);
    return total / 40;
  };
  const meanRewardHeadOff = await abReward(false);
  const meanRewardHeadOn = await abReward(true);
  // The combiner predicts P(immediate reward), not long-term value: calibration
  // alone must not pass it. Paired reward must also not materially regress.
  const rewardDelta = meanRewardHeadOn - meanRewardHeadOff;
  const killed = calibrationKilled || rewardDelta < -0.1;

  const report = {
    artifactDigest: result.artifactDigest,
    collected: rows.length,
    holdoutCount: holdoutRows.length,
    candidate,
    baselineRawValue: baseline,
    brierDelta: candidate.brier - baseline.brier,
    eceDelta: candidate.ece - baseline.ece,
    meanRewardHeadOff,
    meanRewardHeadOn,
    rewardDelta,
    verdict: killed ? 'KEEP_OFFLINE' : 'PASS',
  };
  console.log(JSON.stringify(report, null, 2));
  await fs.mkdir(join(ROOT, '.reports/training'), { recursive: true });
  await fs.writeFile(OUT, JSON.stringify(report, null, 2) + '\n');
  console.log(`report written: ${OUT}; artifact: ${ARTIFACT_DIR}`);
  if (killed) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(2);
});
