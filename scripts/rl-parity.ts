#!/usr/bin/env tsx

/**
 * RL Parity Experiment Runner
 *
 * Usage:
 *   pnpm exec tsx scripts/rl-parity.ts --env bandit --baseline epsilon-greedy --seeds 10
 *   pnpm exec tsx scripts/rl-parity.ts --env gridworld --baseline qlearning --seeds 10
 */

import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import { BanditGame } from '@senars/game/impls/BanditGame.js';
import { GridWorldGame } from '@senars/game/impls/GridWorldGame.js';
import { NAR, operationTerm, TermBuilder } from '@senars/nar';
import {
  BanditNativeAgent,
  BeliefPerceptionAdapter,
  DQN,
  GoalActionAdapter,
  GridWorldNativeAgent,
  type NativeSenarsAgent,
  NonStationaryNativeAgent,
  PPO,
  RewardBeliefAdapter,
} from '@senars/rl';
import {
  computeSeedPassRate,
  meetsParityAcceptance,
  PER_SEED_RATIO_FLOOR,
} from '@senars/rl/parity-acceptance.js';
import { pct } from '@senars/util/format';
import { mean, stdDev } from '@senars/util/numeric';
import { mulberry32 } from '@senars/util/random';
import { program } from 'commander';
import { EpsilonGreedy, UCB1 } from '../tests/nar/rl/baselines/bandit.js';
import { QLearning, SARSA } from '../tests/nar/rl/baselines/gridworld.js';

program
  .name('rl-parity')
  .description('Run RL parity experiments for SeNARS12')
  .requiredOption('-e, --env <type>', 'Environment: bandit, gridworld, nonstationary')
  .requiredOption('-b, --baseline <type>', 'Baseline: epsilon-greedy, ucb, qlearning, sarsa, dqn, ppo')
  .option('-s, --seeds <number>', 'Number of seeds', '10')
  .option('-m, --mode <type>', 'Mode: direct, adapter, native, both', 'native')
  .option('-o, --output <dir>', 'Output directory', '.reports/rl-parity')
  .option('--episodes <number>', 'Episodes per seed', '50')
  .option('--steps <number>', 'Steps per episode', '20')
  .parse();

const options = program.opts();

type EnvType = 'bandit' | 'gridworld' | 'nonstationary';
type BaselineType = 'epsilon-greedy' | 'ucb' | 'qlearning' | 'sarsa' | 'dqn' | 'ppo';
type ModeType = 'direct' | 'adapter' | 'native' | 'both';

const envType = options.env as EnvType;
const baselineType = options.baseline as BaselineType;
const mode = options.mode as ModeType;
const numSeeds = parseInt(options.seeds, 10);
const outputDir = options.output;
const episodesPerSeed = parseInt(options.episodes, 10);
const stepsPerEpisode = parseInt(options.steps, 10);

// Ensure output directory exists
await fs.mkdir(outputDir, { recursive: true });

// Experiment configuration
const baseBanditConfig = {
  numArms: 3,
  armMeans: [0.2, 0.5, 0.8],
};

const baseGridConfig = {
  // Simple 3x3 grid without walls (matches m35-gridworld-validation.test.ts)
  grid: ['S..', '...', '..G'],
};

const baseNonStationaryConfig = {
  numArms: 2,
  initialMeans: [0.8, 0.2],
  changeInterval: 10,
  changeMagnitude: 0.3,
};

const narConfig = {
  enableTools: true,
  enableSelf: false,
  enableRLFP: false,
  persistState: false,
  maxConcepts: 10000,
  maxDerivationsPerStep: 1000,
  maxDerivationDepth: 20,
  activationDecayRate: 0.01,
  consolidationInterval: 1000,
  cpuThrottleMs: 0,
  sampleSize: 100,
  cyclesPerStep: 10,
};

const narConfigGridWorld = {
  ...narConfig,
  maxDerivationsPerStep: 200, // Lower for gridworld to speed up
  maxDerivationDepth: 15,
};

function createGame(envType: EnvType, seed: number) {
  switch (envType) {
    case 'bandit':
      return new BanditGame({ ...baseBanditConfig, seed });
    case 'gridworld':
      return new GridWorldGame({ ...baseGridConfig, seed });
    case 'nonstationary':
      return new BanditGame({
        ...baseNonStationaryConfig,
        armMeans: baseNonStationaryConfig.initialMeans,
        drift: {
          changeInterval: baseNonStationaryConfig.changeInterval,
          changeMagnitude: baseNonStationaryConfig.changeMagnitude,
        },
        seed,
      });
    default:
      throw new Error(`Unknown environment: ${envType}`);
  }
}

function createBaseline(baselineType: BaselineType, seed: number, numArms: number = 3) {
  switch (baselineType) {
    case 'epsilon-greedy':
      return new EpsilonGreedy({ numArms, epsilon: 0.1, seed });
    case 'ucb':
      return new UCB1({ numArms, seed, c: 2 });
    case 'qlearning':
      return new QLearning({ alpha: 0.1, gamma: 0.99, epsilon: 0.1, seed });
    case 'sarsa':
      return new SARSA({ alpha: 0.1, gamma: 0.99, epsilon: 0.1, seed });
    case 'dqn':
      return new DQN({ gamma: 0.99, epsilon: 0.1, seed });
    case 'ppo':
      return new PPO({ gamma: 0.99, seed });
    default:
      throw new Error(`Unknown baseline: ${baselineType}`);
  }
}

async function runDirectBaseline(
  env: any,
  baseline: any,
  episodes: number,
  steps: number
): Promise<number[]> {
  const rewards: number[] = [];
  for (let ep = 0; ep < episodes; ep++) {
    env.reset();
    rewards.push(baseline.runEpisode(env, steps));
  }
  return rewards;
}

async function runAdapterWrapped(
  env: any,
  baseline: any,
  episodes: number,
  steps: number,
  envType: EnvType,
  seed: number
): Promise<number[]> {
  const nar = new NAR({ ...narConfig, rng: mulberry32(seed) });
  const perception = new BeliefPerceptionAdapter(nar, { sensorConfidence: 0.95 }, seed);
  const actionAdapter = new GoalActionAdapter(nar);
  const rewardAdapter = new RewardBeliefAdapter(nar, { rng: mulberry32(seed + 1) });

  // Register tools based on environment
  if (envType === 'bandit' || envType === 'nonstationary') {
    const numArms = envType === 'bandit' ? 3 : 2;
    for (let i = 0; i < numArms; i++) {
      nar.tools.register({
        name: `pull_arm_${i}`,
        description: `Pull arm ${i}`,
        parameters: { type: 'object', properties: {} },
        execute: async () => ({ success: true, content: { arm: i } }),
      });
    }
  } else if (envType === 'gridworld') {
    const toolConfigs = [
      { name: 'move_up', execute: async () => ({ success: true, content: { dir: 0 } }) },
      { name: 'move_right', execute: async () => ({ success: true, content: { dir: 1 } }) },
      { name: 'move_down', execute: async () => ({ success: true, content: { dir: 2 } }) },
      { name: 'move_left', execute: async () => ({ success: true, content: { dir: 3 } }) },
    ];
    for (const tool of toolConfigs) {
      nar.tools.register({
        name: tool.name,
        description: tool.name,
        parameters: { type: 'object', properties: {} },
        execute: tool.execute,
      });
    }
  }

  const rewards: number[] = [];
  for (let ep = 0; ep < episodes; ep++) {
    env.reset();
    let episodeReward = 0;

    for (let step = 0; step < steps; step++) {
      let actionIdx: number;
      let stateId: string;
      let actionName: string;

      if (envType === 'gridworld') {
        // GridWorld baseline needs state for selectAction
        const state = env.state();
        stateId = `s_${state.row}_${state.col}`;
        actionIdx = baseline.selectAction(state);
        const actionNames = ['move_up', 'move_right', 'move_down', 'move_left'];
        actionName = actionNames[actionIdx] ?? `unknown_${actionIdx}`;
      } else {
        // Bandit baseline doesn't need state
        actionIdx = baseline.selectAction();
        stateId = `state:${actionIdx}`;
        actionName = `pull_arm_${actionIdx}`;
      }

      perception.perceive({ stateId, reward: 0 });

      const goalTerm = actionAdapter.buildGoalTerm({ name: actionName });
      await nar.tools.executeToolGoal(goalTerm);
      const { reward, terminal } = env.step(actionIdx);
      const nextState = env.state();

      // Update baseline with proper parameters
      if (envType === 'gridworld') {
        baseline.update(env.state(), actionIdx, reward, nextState, terminal);
      } else {
        baseline.update(actionIdx, reward);
      }

      const stateTerm = TermBuilder.atom(stateId);
      const actionTerm = operationTerm(actionName);
      rewardAdapter.processReward(stateTerm, actionTerm, reward);

      episodeReward += reward;
      if (terminal) break;
    }
    rewards.push(episodeReward);
  }
  return rewards;
}

async function runNativeSenars(
  env: any,
  episodes: number,
  steps: number,
  envType: EnvType,
  seed: number
): Promise<number[]> {
  const config = envType === 'gridworld' ? narConfigGridWorld : narConfig;
  // Seed the NAR, not just the game: without this the memory bags and the
  // stochastic strategies draw from Math.random and the ratio measures machine
  // load (TODO27 §15.3/§16).
  const nar = new NAR({ ...config, rng: mulberry32(seed) });

  let agent: NativeSenarsAgent;
  const maxDerivationsPerStep = envType === 'gridworld' ? 3 : 3;

  switch (envType) {
    case 'bandit':
      agent = new BanditNativeAgent(nar, 3, maxDerivationsPerStep);
      break;
    case 'gridworld':
      agent = new GridWorldNativeAgent(nar, maxDerivationsPerStep, nar.rng);
      break;
    case 'nonstationary':
      agent = new NonStationaryNativeAgent(nar, 2, maxDerivationsPerStep);
      break;
    default:
      throw new Error(`Unknown environment for native agent: ${envType}`);
  }

  const rewards: number[] = [];
  for (let ep = 0; ep < episodes; ep++) {
    const episodeReward = await agent.runEpisode(env, steps);
    rewards.push(episodeReward);
  }
  return rewards;
}

async function runExperiment(
  seed: number
): Promise<{ baselineRewards: number[]; senarsRewards: number[] }> {
  let env: any;
  let baseline: any;

  // Create environment and baseline based on type
  switch (envType) {
    case 'bandit':
      env = createGame('bandit', seed);
      baseline = createBaseline(baselineType, seed + 1000, 3);
      break;
    case 'gridworld':
      env = createGame('gridworld', seed);
      baseline = createBaseline(baselineType, seed + 1000);
      break;
    case 'nonstationary':
      env = createGame('nonstationary', seed);
      baseline = createBaseline('epsilon-greedy', seed + 1000, 2); // Non-stationary has 2 arms
      break;
  }

  let baselineRewards: number[];
  let senarsRewards: number[];

  if (mode === 'direct') {
    baselineRewards = await runDirectBaseline(env, baseline, episodesPerSeed, stepsPerEpisode);
    senarsRewards = []; // Not applicable
  } else if (mode === 'adapter') {
    baselineRewards = await runDirectBaseline(env, baseline, episodesPerSeed, stepsPerEpisode);
    senarsRewards = await runAdapterWrapped(
      env,
      baseline,
      episodesPerSeed,
      stepsPerEpisode,
      envType,
      seed
    );
  } else {
    // native or both - both run baseline + native for parity comparison
    // Run baseline for comparison
    const baselineEnv = await createGame(envType, seed);
    const numArms = envType === 'nonstationary' ? 2 : 3;
    const baselineAgent = createBaseline(baselineType, seed + 2000, numArms);
    baselineRewards = await runDirectBaseline(
      baselineEnv,
      baselineAgent,
      episodesPerSeed,
      stepsPerEpisode
    );
    senarsRewards = await runNativeSenars(env, episodesPerSeed, stepsPerEpisode, envType, seed);
  }

  return { baselineRewards, senarsRewards };
}

function computeMetrics(baselineRewards: number[], senarsRewards: number[]): any {
  const avgBaseline = mean(baselineRewards);
  const avgSenars = mean(senarsRewards);

  const baselineStd = stdDev(baselineRewards);
  const senarsStd = stdDev(senarsRewards);

  return {
    avgBaselineReward: avgBaseline,
    avgSenarsReward: avgSenars,
    baselineStd,
    senarsStd,
    ratio: avgSenars / Math.max(0.001, avgBaseline),
  };
}

async function main() {
  console.log(`Starting RL Parity Experiment`);
  console.log(`  Environment: ${envType}`);
  console.log(`  Baseline: ${baselineType}`);
  console.log(`  Mode: ${mode}`);
  console.log(`  Seeds: ${numSeeds}`);
  console.log(`  Episodes per seed: ${episodesPerSeed}`);
  console.log(`  Steps per episode: ${stepsPerEpisode}`);
  console.log('');

  const allResults: any[] = [];
  let seedPassCount = 0;

  for (let seed = 0; seed < numSeeds; seed++) {
    console.log(`Running seed ${seed + 1}/${numSeeds}...`);

    const { baselineRewards, senarsRewards } = await runExperiment(seed);
    const metrics = computeMetrics(baselineRewards, senarsRewards);

    allResults.push({
      seed,
      baselineRewards,
      senarsRewards,
      ...metrics,
    });

    // Check if this seed passes
    const threshold = mode === 'adapter' ? 0.95 : PER_SEED_RATIO_FLOOR;
    if (metrics.ratio >= threshold) {
      seedPassCount++;
    }

    console.log(
      `  Baseline: ${metrics.avgBaselineReward.toFixed(3)} ± ${metrics.baselineStd.toFixed(3)}`
    );
    console.log(
      `  SeNARS:   ${metrics.avgSenarsReward.toFixed(3)} ± ${metrics.senarsStd.toFixed(3)}`
    );
    console.log(`  Ratio:    ${metrics.ratio.toFixed(3)}`);
    console.log('');
  }

  // Aggregate results
  const avgBaseline = allResults.reduce((sum, r) => sum + r.avgBaselineReward, 0) / numSeeds;
  const avgSenars = allResults.reduce((sum, r) => sum + r.avgSenarsReward, 0) / numSeeds;
  const overallRatio = avgSenars / Math.max(0.001, avgBaseline);
  const passRate = computeSeedPassRate(allResults);

  const summary = {
    environment: envType,
    baseline: baselineType,
    mode,
    seeds: numSeeds,
    episodesPerSeed,
    stepsPerEpisode,
    baselineReturn: avgBaseline,
    senarsReturn: avgSenars,
    ratio: overallRatio,
    seedPassRate: passRate,
    pass: meetsParityAcceptance(envType, overallRatio, passRate),
    perSeedResults: allResults,
  };

  // Write summary
  const summaryPath = join(outputDir, `summary-${envType}-${baselineType}-${mode}.json`);
  await fs.writeFile(summaryPath, JSON.stringify(summary, null, 2));
  console.log(`Summary written to ${summaryPath}`);

  // Write CSV
  const csvPath = join(outputDir, `${envType}-${baselineType}-${mode}.csv`);
  const csvHeader = 'seed,avgBaseline,avgSenars,ratio\n';
  const csvRows = allResults
    .map(
      (r) =>
        `${r.seed},${r.avgBaselineReward.toFixed(4)},${r.avgSenarsReward.toFixed(4)},${r.ratio.toFixed(4)}`
    )
    .join('\n');
  await fs.writeFile(csvPath, csvHeader + csvRows);
  console.log(`CSV written to ${csvPath}`);

  // Print summary
  console.log('\n=== SUMMARY ===');
  console.log(`Environment: ${envType}`);
  console.log(`Baseline: ${baselineType}`);
  console.log(`Mode: ${mode}`);
  console.log(`Seeds: ${numSeeds}`);
  console.log(`Baseline Return: ${avgBaseline.toFixed(4)}`);
  console.log(`SeNARS Return: ${avgSenars.toFixed(4)}`);
  console.log(`Ratio: ${overallRatio.toFixed(4)}`);
  console.log(`Seed Pass Rate: ${pct(passRate, 1)}`);
  console.log(`Overall Pass: ${summary.pass ? 'YES' : 'NO'}`);

  process.exit(summary.pass ? 0 : 1);
}

main().catch(console.error);
