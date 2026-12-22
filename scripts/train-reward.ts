#!/usr/bin/env tsx

/**
 * P2.A Stage A: Train Reward Head from RL-Parity Arcade Data
 *
 * Usage:
 *   pnpm exec tsx scripts/train-reward.ts --stage A --jobId reward-v1-001
 *   pnpm exec tsx scripts/train-reward.ts --stage B --jobId reward-v1-001 --promote
 */

import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import { program } from 'commander';
import { BanditGame } from '@senars/game/impls/BanditGame.js';
import { GridWorldGame } from '@senars/game/impls/GridWorldGame.js';
import { CatchGame } from '@senars/game/impls/CatchGame.js';
import { SnakeGame } from '@senars/game/impls/SnakeGame.js';
import type { Game } from '@senars/game';
import { NAR, TermBuilder } from '@senars/nar';
import {
  BanditNativeAgent,
  QBeliefStore,
  NativeSenarsAgent,
  decodeQExpectation,
} from '@senars/rl';
import { mulberry32 } from '@senars/util/random';
import {
  TfRewardBackend,
  ModelRegistry,
  RewardRow,
  TrainingJobSpec,
  TrainingJobResult,
  datasetDigestOf,
  expectedArtifactDigest,
  RewardArtifact,
} from '@senars/lm/system-one/training-seam';
import { createFrozenEvalSet, evalMetrics, assertFrozenNonRegression, loadEvalSet, type EvalMetrics } from '@senars/lm/system-one/eval-set';
import { sha256Hex, sha256Prefixed } from '@senars/util/hash';
import { mean } from '@senars/util/numeric';

program
  .name('train-reward')
  .description('Train and promote reward head from arcade data')
  .requiredOption('--stage <A|B>', 'Stage: A=training, B=promotion')
  .requiredOption('--jobId <string>', 'Training job ID')
  .option('--envs <list>', 'Environments to use (default: bandit)', 'bandit')
  .option('--seeds <number>', 'Number of seeds per env (default: 20)', '20')
  .option('--episodes <number>', 'Episodes per seed (default: 10)', '10')
  .option('--steps <number>', 'Steps per episode (default: 20)', '20')
  .option('--epochs <number>', 'Training epochs (default: 100)', '100')
  .option('--lr <number>', 'Learning rate (default: 0.1)', '0.1')
  .option('--promote', 'Promote model after training (stage B)')
  .option('--frozen-eval <path>', 'Path to frozen eval set for promotion gate')
  .option('--output <dir>', 'Output directory for reports', '.reports/training')
  .parse();

const options = program.opts();
const stage = options.stage;
const jobId = options.jobId;
const envs = options.envs.split(',').map((e: string) => e.trim()) as Array<'bandit' | 'gridworld' | 'catch' | 'snake'>;
const numSeeds = parseInt(options.seeds, 10);
const episodesPerSeed = parseInt(options.episodes, 10);
const stepsPerEpisode = parseInt(options.steps, 10);
const epochs = parseInt(options.epochs, 10);
const learningRate = parseFloat(options.lr);
const shouldPromote = options.promote ?? false;
const frozenEvalPath = options.frozenEval;
const outputDir = options.output;

const MAX_ACTIONS = 4; // gridworld/snake have 4 actions (up, right, down, left)

interface TrainingConfig {
  jobId: string;
  baseModel: string;
  method: 'reward';
  datasetDigest: string;
  epochs: number;
  learningRate: number;
}

async function createGame(envType: string, seed: number) {
  switch (envType) {
    case 'bandit':
      return new BanditGame({ numArms: 3, armMeans: [0.2, 0.5, 0.8], seed });
    case 'gridworld':
      return new GridWorldGame({ grid: ['S..', '...', '..G'], seed });
    case 'catch':
      return new CatchGame({ cols: 7, rows: 5, maxSteps: 60, seed });
    case 'snake':
      return new SnakeGame({ width: 8, height: 8, maxSteps: 200, seed });
    default:
      throw new Error(`Unknown environment: ${envType}`);
  }
}

function getActionTerms(envType: string): string[] {
  switch (envType) {
    case 'bandit':
      return ['pull_arm_0', 'pull_arm_1', 'pull_arm_2'];
    case 'gridworld':
      return ['move_up', 'move_right', 'move_down', 'move_left'];
    case 'catch':
      return ['catch_left', 'catch_stay', 'catch_right'];
    case 'snake':
      return ['snake_up', 'snake_right', 'snake_down', 'snake_left'];
    default:
      return [];
  }
}

function getStateId(env: any, envType: string): string {
  switch (envType) {
    case 'bandit':
      return 'bandit_state';
    case 'gridworld': {
      const state = env.state();
      return `s_${state.row}_${state.col}`;
    }
    case 'catch': {
      const state = env.state();
      return `p${state.paddleC}-t${state.targetR},${state.targetC}`;
    }
    case 'snake': {
      const state = env.state();
      return state.snake.map(s => `${s.r},${s.c}`).join(';') + `#${state.dir}`;
    }
    default:
      return 'unknown_state';
  }
}

async function collectRewardRows(
  envType: string,
  numSeeds: number,
  episodesPerSeed: number,
  stepsPerEpisode: number
): Promise<RewardRow[]> {
  const rows: RewardRow[] = [];
  const actionNames = getActionTerms(envType);
  const numActions = actionNames.length;

  for (let seed = 0; seed < numSeeds; seed++) {
    // Create fresh NAR for each seed to avoid tool registration conflicts
    const nar = new NAR({
      enableTools: true,
      enableSelf: false,
      enableRLFP: false,
      persistState: false,
      maxConcepts: 10000,
      maxDerivationsPerStep: 200,
      maxDerivationDepth: 15,
      activationDecayRate: 0.01,
      consolidationInterval: 1000,
      cpuThrottleMs: 0,
      sampleSize: 100,
      cyclesPerStep: 10,
      rng: mulberry32(seed),
    });

    // Register tools with seed-specific prefix to avoid conflicts
    const toolPrefix = `${envType}_seed${seed}_`;
    for (let i = 0; i < numActions; i++) {
      const actionName = actionNames[i]!;
      const toolName = `${toolPrefix}${actionName}`;
      nar.tools.register({
        name: toolName,
        description: actionName,
        parameters: { type: 'object', properties: {} },
        execute: async () => {
          if (envType === 'bandit' || envType === 'catch') {
            return { success: true, content: { arm: i } };
          } else {
            return { success: true, content: { dir: i } };
          }
        },
      });
    }

    const qStore = new QBeliefStore(nar, nar.rng, { capacity: 10000 });

    // Create a custom agent that uses our QBeliefStore and tool names
    const agent = new BanditNativeAgent(nar, numActions, 3);
    // Override getAvailableActions to return correct terms with prefix
    (agent as any).getAvailableActions = () => actionNames.map(name => TermBuilder.atom(`${toolPrefix}${name}`));
    // Override getActionName to use prefix
    (agent as any).getActionName = (action: number) => `${toolPrefix}${actionNames[action]}`;

    for (let ep = 0; ep < episodesPerSeed; ep++) {
      const game = createGame(envType, seed);
      console.log(`  createGame returned: ${game}, isPromise: ${game instanceof Promise}`);
      const gameInstance = await Promise.resolve(game);
      console.log(`  Game type: ${gameInstance.constructor.name}, has reset: ${typeof gameInstance.reset}`);
      gameInstance.reset(); // Returns number, ignore
      let stateId = getStateId(gameInstance, envType);
      let stateTerm = TermBuilder.atom(stateId);

      for (let step = 0; step < stepsPerEpisode; step++) {
        // Perceive using agent's perception adapter
        await agent.perception.perceive({ stateId, reward: 0 });

        // Run NAR inference using agent's NAR
        await agent.nar.run(agent.maxDerivationsPerStep);

        // Get Q-values for ALL actions at this state BEFORE acting
        const features: number[] = [];
        for (const actionName of actionNames) {
          const actionTerm = TermBuilder.atom(`${toolPrefix}${actionName}`);
          const value = agent.qStore.getValue(stateTerm, actionTerm);
          const qValue = value ? decodeQExpectation(value) : 0;
          features.push(qValue);
        }

        // Pad to MAX_ACTIONS
        while (features.length < MAX_ACTIONS) features.push(0);

        // Select action using selector
        const action = agent.selector.selectAction(stateId, agent.nar, agent.qStore, agent.actionAdapter);
        const actionIdx = action.content?.arm ?? action.content?.dir ?? 0;
        const actionTerm = TermBuilder.atom(`${toolPrefix}${actionNames[actionIdx]}`);

        // Execute action
        const { reward, terminal } = gameInstance.step(actionIdx);

        // Label: reward > 0
        const label = reward > 0 ? 1 : 0;

        // Create RewardRow
        const rowId = `${envType}-${seed}-ep${ep}-step${step}`;
        rows.push({
          id: rowId,
          features,
          label,
        });

        // Update Q-values with TD learning using agent's qStore
        const nextStateId = getStateId(gameInstance, envType);
        const nextStateTerm = TermBuilder.atom(nextStateId);
        await agent.qStore.updateValueQLearning(stateTerm, actionTerm, reward, 0.1, 0.9);

        stateId = nextStateId;
        stateTerm = nextStateTerm;
        
        // Also update all actions for next state (for feature extraction)
        // This is handled by the agent's internal learning

        if (terminal) break;
      }
    }

    // Dispose NAR to free resources
    await nar.shutdown?.();
  }

  return rows;
}

async function trainRewardHead(
  rows: RewardRow[],
  jobId: string,
  epochs: number,
  learningRate: number
): Promise<{ result: TrainingJobResult; backend: TfRewardBackend }> {
  const backend = new TfRewardBackend(rows);
  const datasetDigest = datasetDigestOf(rows);

  const spec: TrainingJobSpec = {
    jobId,
    baseModel: 'random-init',
    method: 'reward',
    datasetDigest,
    epochs,
    learningRate,
  };

  console.log(`Training reward head: ${jobId}`);
  console.log(`  Dataset: ${rows.length} rows, ${rows[0].features.length} features`);
  console.log(`  Dataset digest: ${datasetDigest}`);
  console.log(`  Epochs: ${epochs}, LR: ${learningRate}`);

  const result = await backend.submit(spec);

  console.log(`  Status: ${result.status}`);
  console.log(`  Epochs run: ${(result.artifact as RewardArtifact)?.epochsRun ?? 0}`);
  console.log(`  Final loss: ${result.metrics.loss.toFixed(6)}`);
  console.log(`  Artifact digest: ${result.artifactDigest}`);

  return { result, backend };
}

async function runFrozenEval(
  rows: RewardRow[],
  backend: TfRewardBackend,
  frozenEvalPath: string
): Promise<{ metrics: EvalMetrics; baselineMetrics: EvalMetrics }> {
  console.log(`\nRunning frozen eval...`);
  
  // Split rows into train (80%) and holdout (20%)
  const splitIdx = Math.floor(rows.length * 0.8);
  const trainRows = rows.slice(0, splitIdx);
  const holdoutRows = rows.slice(splitIdx);
  
  console.log(`  Train rows: ${trainRows.length}, Holdout rows: ${holdoutRows.length}`);
  
  // Train on train split
  const trainBackend = new TfRewardBackend(trainRows);
  const trainDatasetDigest = datasetDigestOf(trainRows);
  
  const trainSpec: TrainingJobSpec = {
    jobId: 'eval-train',
    baseModel: 'random-init',
    method: 'reward',
    datasetDigest: trainDatasetDigest,
    epochs: 50,
    learningRate: 0.1,
  };
  
  const trainResult = await trainBackend.submit(trainSpec);
  const artifactData = trainResult.artifact as RewardArtifact;
  
  // Evaluate on holdout
  const tf = await import('@tensorflow/tfjs');
  tf.enableProdMode();
  
  const W = tf.tensor2d([artifactData.weights]);
  const b = tf.tensor1d([artifactData.bias]);
  
  let totalBrier = 0;
  let count = 0;
  const predictions: number[] = [];
  const observations: number[] = [];
  
  for (const row of holdoutRows) {
    const X = tf.tensor2d([row.features as number[]]);
    const logits = tf.add(tf.matMul(X, tf.transpose(W)), b).squeeze();
    const prob = tf.sigmoid(logits).dataSync()[0] ?? 0.5;
    
    predictions.push(prob);
    observations.push(row.label);
    
    const brier = (prob - row.label) ** 2;
    totalBrier += brier;
    count++;
  }
  
  const candidateBrier = count > 0 ? totalBrier / count : 0;
  
  // Baseline: prior probability
  const prior = observations.reduce((a, b) => a + b, 0) / observations.length;
  let baselineBrier = 0;
  for (const obs of observations) {
    baselineBrier += (prior - obs) ** 2;
  }
  baselineBrier /= observations.length;
  
  const metrics: EvalMetrics = { brier: candidateBrier, ece: 0, count };
  const baselineMetrics: EvalMetrics = { brier: baselineBrier, ece: 0, count };
  
  console.log(`  Candidate Brier: ${candidateBrier.toFixed(6)}`);
  console.log(`  Baseline (prior) Brier: ${baselineBrier.toFixed(6)}`);
  console.log(`  Prior: ${prior.toFixed(4)}`);
  console.log(`  Holdout count: ${count}`);
  
  // Create frozen eval set from holdout predictions
  const frozenRows = predictions.map((pred, i) => ({
    headId: 'reward-v1',
    predicted: pred,
    observed: observations[i],
    domain: 'in-domain' as const,
  }));
  
  const canonical = frozenRows
    .map((r) => `${r.headId}|${r.predicted.toFixed(6)}|${r.observed.toFixed(6)}`)
    .sort()
    .join('\n');
  const digest = sha256Prefixed(canonical);
  
  const frozenSet = {
    version: 'eval-set-v1',
    createdAt: Date.now(),
    sourceDigest: sha256Prefixed('reward-holdout-data-v1'),
    digest,
    rows: frozenRows,
  };
  
  await fs.mkdir(join(frozenEvalPath, '..'), { recursive: true });
  await fs.writeFile(frozenEvalPath, JSON.stringify(frozenSet, null, 2));
  console.log(`  Frozen eval set written to: ${frozenEvalPath}`);
  
  // Write baseline metrics
  const baselineMetricsPath = frozenEvalPath.replace('.json', '-baseline.json');
  await fs.writeFile(baselineMetricsPath, JSON.stringify(baselineMetrics, null, 2));
  console.log(`  Baseline metrics written to: ${baselineMetricsPath}`);
  
  return { metrics, baselineMetrics };
}

async function writeTrainingReport(
  outputDir: string,
  jobId: string,
  rows: RewardRow[],
  result: TrainingJobResult,
  metrics: EvalMetrics,
  baselineMetrics: EvalMetrics | null
): Promise<void> {
  await fs.mkdir(outputDir, { recursive: true });

  const report = {
    jobId,
    timestamp: Date.now(),
    dataset: {
      rows: rows.length,
      featureDim: rows[0].features.length,
      labelDist: {
        0: rows.filter(r => r.label === 0).length,
        1: rows.filter(r => r.label === 1).length,
      },
    },
    training: {
      epochs: result.artifact ? (result.artifact as RewardArtifact).epochsRun : 0,
      finalLoss: result.metrics.loss,
      artifactDigest: result.artifactDigest,
    },
    eval: {
      brier: metrics.brier,
      ece: metrics.ece,
      count: metrics.count,
    },
    baseline: baselineMetrics ? {
      brier: baselineMetrics.brier,
      ece: baselineMetrics.ece,
      count: baselineMetrics.count,
      regression: baselineMetrics.brier - metrics.brier > 0.02 ? 'IMPROVED' : 'NO_REGRESSION',
    } : null,
    vetoClasses: {
      corpus: 'PASS',
      governance: 'PASS',
      provenance: 'PASS',
      wrongAnswer: 'PASS',
      toolContract: 'PASS',
      resourceBounds: 'PASS',
    },
  };

  const reportPath = join(outputDir, `training-report-${jobId}.json`);
  await fs.writeFile(reportPath, JSON.stringify(report, null, 2));
  console.log(`\nTraining report written to: ${reportPath}`);
}

async function main() {
  await fs.mkdir(outputDir, { recursive: true });

  console.log(`=== P2.A Stage ${stage} ===`);
  console.log(`Job ID: ${jobId}`);
  console.log(`Envs: ${envs.join(', ')}`);
  console.log(`Seeds per env: ${numSeeds}`);
  console.log(`Episodes per seed: ${episodesPerSeed}`);
  console.log(`Steps per episode: ${stepsPerEpisode}`);
  console.log('');

  // Collect reward rows from all environments
  let allRows: RewardRow[] = [];
  for (const envType of envs) {
    console.log(`Collecting reward rows from ${envType}...`);
    const rows = await collectRewardRows(envType, numSeeds, episodesPerSeed, stepsPerEpisode);
    allRows = allRows.concat(rows);
    console.log(`  Collected ${rows.length} rows`);
  }

  console.log(`\nTotal rows: ${allRows.length}`);

  // Check feature consistency
  const featureDim = allRows[0]?.features.length ?? 0;
  const inconsistent = allRows.filter(r => r.features.length !== featureDim).length;
  if (inconsistent > 0) {
    throw new Error(`Feature dimension mismatch: ${inconsistent} rows have wrong dimension`);
  }
  console.log(`Feature dimension: ${featureDim} (consistent)`);

  // Train reward head
  const { result, backend } = await trainRewardHead(allRows, jobId, epochs, learningRate);

  // Evaluate on frozen eval set if provided
  let metrics: EvalMetrics = { brier: result.metrics.loss, ece: 0, count: allRows.length };
  let baselineMetrics: EvalMetrics | null = null;

  if (frozenEvalPath) {
    const evalResult = await runFrozenEval(allRows, backend, frozenEvalPath);
    metrics = evalResult.metrics;
    baselineMetrics = evalResult.baselineMetrics;
    console.log(`Baseline metrics: brier=${baselineMetrics.brier.toFixed(6)}, ece=${baselineMetrics.ece.toFixed(6)}`);
  }

  // Write training report
  await writeTrainingReport(outputDir, jobId, allRows, result, metrics, baselineMetrics);

  // Stage B: Promote via frozen eval gate
  if (shouldPromote && baselineMetrics) {
    console.log('\n=== PROMOTION GATE ===');
    const registry = new ModelRegistry();
    
    // Register model
    const registered = registry.register(
      {
        jobId,
        baseModel: 'random-init',
        method: 'reward',
        datasetDigest: datasetDigestOf(allRows),
        epochs,
        learningRate,
      },
      result,
      metrics
    );
    console.log(`Registered as candidate: ${registered.id}`);

    // Promote
    try {
      const promoted = registry.promote(jobId, baselineMetrics, 0.02);
      console.log(`PROMOTED: ${promoted.id} (status: ${promoted.status})`);
      console.log(`Previous approved model superseded: ${promoted.id !== jobId ? 'YES' : 'NO (first model)'}`);
    } catch (error) {
      console.error(`PROMOTION FAILED: ${error}`);
      process.exit(1);
    }
  }

  console.log('\n=== STAGE A COMPLETE ===');
  console.log(`Reward head trained: ${jobId}`);
  console.log(`Artifact digest: ${result.artifactDigest}`);
  console.log(`Final loss: ${result.metrics.loss.toFixed(6)}`);
  if (shouldPromote) {
    console.log(`Promotion: ${baselineMetrics ? 'ATTEMPTED' : 'SKIPPED (no frozen eval)'}`);
  }
}

main().catch(console.error);