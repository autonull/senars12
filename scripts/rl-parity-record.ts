#!/usr/bin/env tsx

/**
 * RL Parity Experiment Runner with Persistence Recording
 *
 * Runs the full P0-DATA suite and records ArcadeTickRecord JSONL to .reports/arcade-runs/
 *
 * Target: 6 envs × 2 baselines × 2 modes × 20 seeds = 480 runs (≥240 valid JSONL files)
 */

import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import { BanditGame } from '@senars/game/impls/BanditGame.js';
import { GridWorldGame } from '@senars/game/impls/GridWorldGame.js';
import { CatchGame } from '@senars/game/impls/CatchGame.js';
import { SnakeGame } from '@senars/game/impls/SnakeGame.js';
import { NAR, operationTerm, TermBuilder } from '@senars/nar';
import {
  BanditNativeAgent,
  BeliefPerceptionAdapter,
  DQN,
  GoalActionAdapter,
  GridWorldNativeAgent,
  NativeSenarsAgent,
  NonStationaryNativeAgent,
  PPO,
  RewardBeliefAdapter,
} from '@senars/rl';
import { RLParityHarness } from '@senars/rl/impls/RLParityHarness.js';
import { pct } from '@senars/util/format';
import { mean, stdDev } from '@senars/util/numeric';
import { mulberry32 } from '@senars/util/random';
import { program } from 'commander';
import { EpsilonGreedy, UCB1 } from '../tests/nar/rl/baselines/bandit.js';
import { QLearning, SARSA } from '../tests/nar/rl/baselines/gridworld.js';

program
  .name('rl-parity-record')
  .description('Run RL parity experiments with persistence recording')
  .option('--seeds <number>', 'Number of seeds per config', '20')
  .option('--episodes <number>', 'Episodes per seed', '10')
  .option('--steps <number>', 'Steps per episode', '20')
  .option('--output <dir>', 'Output directory', '.reports/arcade-runs')
  .option('--envs <list>', 'Comma-separated environments to run', 'bandit,gridworld,nonstationary')
  .option('--baselines <list>', 'Comma-separated baselines to run', 'epsilon-greedy,qlearning')
  .option('--modes <list>', 'Comma-separated modes to run', 'native,adapter')
  .parse();

const options = program.opts();

const numSeeds = parseInt(options.seeds, 10);
const episodesPerSeed = parseInt(options.episodes, 10);
const stepsPerEpisode = parseInt(options.steps, 10);
const outputDir = options.output;
const envs = options.envs.split(',').map((e: string) => e.trim()) as Array<'bandit' | 'gridworld' | 'catch' | 'snake' | 'nonstationary'>;
const baselines = options.baselines.split(',').map((b: string) => b.trim()) as Array<'epsilon-greedy' | 'ucb' | 'qlearning' | 'sarsa' | 'dqn' | 'ppo'>;
const modes = options.modes.split(',').map((m: string) => m.trim()) as Array<'native' | 'adapter' | 'direct'>;

const baseBanditConfig = {
  numArms: 3,
  armMeans: [0.2, 0.5, 0.8],
};

const baseGridConfig = {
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
  maxDerivationsPerStep: 200,
  maxDerivationDepth: 15,
};

function createGame(envType: string, seed: number) {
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
    case 'catch':
      return new CatchGame({ cols: 7, rows: 5, maxSteps: 60, seed });
    case 'snake':
      return new SnakeGame({ width: 8, height: 8, maxSteps: 200, seed });
    default:
      throw new Error(`Unknown environment: ${envType}`);
  }
}

function createBaseline(baselineType: string, seed: number, numArms: number = 3) {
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

function getNumArms(envType: string): number {
  return envType === 'nonstationary' ? 2 : 3;
}

function getBaselineDisplayName(baseline: string): string {
  switch (baseline) {
    case 'epsilon-greedy': return 'epsilon-greedy';
    case 'ucb': return 'ucb';
    case 'qlearning': return 'qlearning';
    case 'sarsa': return 'sarsa';
    default: return baseline;
  }
}

function sanitizeStateId(stateId: string): string {
  return stateId.replace(/[:,\-;#]/g, '_');
}

async function runDirectBaselineRecorded(
  harness: RLParityHarness,
  env: any,
  baseline: any,
  episodes: number,
  steps: number,
  envType: string,
  baselineName: string,
  mode: string,
  seed: number
): Promise<number[]> {
  const brierHarness = harness.getBrierHarness();
  const rewards: number[] = [];

  for (let ep = 0; ep < episodes; ep++) {
    env.reset();
    let episodeReward = 0;
    const episodeGameId = `${seed}-ep${ep}`;

    for (let step = 0; step < steps; step++) {
      const startTime = performance.now();
      let actionIdx: number;
      let stateId: string;
      let predicted = 0.5;

      if (envType === 'gridworld') {
        const state = env.state();
        stateId = sanitizeStateId(`s_${state.row}_${state.col}`);
        actionIdx = baseline.selectAction(state);
        const qValues = baseline.getQValues(state);
        const maxQ = Math.max(...qValues);
        const bestActions = qValues.map((q: number, i: number) => (q === maxQ ? i : -1)).filter((i: number) => i >= 0);
        const epsilon = (baseline as any).epsilon ?? 0.1;
        if (bestActions.includes(actionIdx)) {
          predicted = 1 - epsilon;
        } else {
          predicted = epsilon / (qValues.length - 1);
        }
      } else if (envType === 'catch') {
        const state = env.state();
        stateId = sanitizeStateId(state.paddleC + '-' + state.targetR + ',' + state.targetC);
        actionIdx = baseline.selectAction(state);
        const qValues = baseline.getQValues(state);
        const maxQ = Math.max(...qValues);
        const bestActions = qValues.map((q: number, i: number) => (q === maxQ ? i : -1)).filter((i: number) => i >= 0);
        const epsilon = (baseline as any).epsilon ?? 0.1;
        if (bestActions.includes(actionIdx)) {
          predicted = 1 - epsilon;
        } else {
          predicted = epsilon / (qValues.length - 1);
        }
      } else if (envType === 'snake') {
        const state = env.state();
        stateId = sanitizeStateId(state.snake.map((s: { r: number; c: number }) => s.r + ',' + s.c).join(';') + '#' + state.dir);
        actionIdx = baseline.selectAction(state);
        const qValues = baseline.getQValues(state);
        const maxQ = Math.max(...qValues);
        const bestActions = qValues.map((q: number, i: number) => (q === maxQ ? i : -1)).filter((i: number) => i >= 0);
        const epsilon = (baseline as any).epsilon ?? 0.1;
        if (bestActions.includes(actionIdx)) {
          predicted = 1 - epsilon;
        } else {
          predicted = epsilon / (qValues.length - 1);
        }
      } else {
        actionIdx = baseline.selectAction();
        stateId = sanitizeStateId(`bandit_state`);
        const counts = baseline.getCounts?.() ?? [];
        const total = counts.reduce((a: number, b: number) => a + b, 0);
        if (total > 0) {
          predicted = counts[actionIdx] / total;
        }
      }

      const { reward, terminal } = env.step(actionIdx);
      const latencyMs = performance.now() - startTime;

      episodeReward += reward;

      // Update baseline
      if (envType === 'gridworld' || envType === 'catch' || envType === 'snake') {
        const nextState = env.state();
        baseline.update?.(stateId, actionIdx, reward, nextState, terminal);
      } else {
        baseline.update?.(actionIdx, reward);
      }

      // Record to BrierHarness
      brierHarness.record({
        arm: baselineName,
        game: episodeGameId,
        stateId,
        action: String(actionIdx),
        predicted,
        observed: reward > 0 ? 1 : 0,
        reward,
        latencyMs,
        handover: false,
      });

      if (terminal) break;
    }
    rewards.push(episodeReward);
  }

  return rewards;
}

async function runAdapterRecorded(
  harness: RLParityHarness,
  env: any,
  baseline: any,
  episodes: number,
  steps: number,
  envType: string,
  baselineName: string,
  seed: number
): Promise<number[]> {
  const brierHarness = harness.getBrierHarness();
  const rewards: number[] = [];

  for (let ep = 0; ep < episodes; ep++) {
    env.reset();
    const nar = new NAR({ ...(envType === 'gridworld' ? narConfigGridWorld : narConfig), rng: mulberry32(seed) });
    const perception = new BeliefPerceptionAdapter(nar, { sensorConfidence: 0.95 }, seed);
    const actionAdapter = new GoalActionAdapter(nar);
    const rewardAdapter = new RewardBeliefAdapter(nar, { rng: mulberry32(seed + 1) });

    // Register tools with env-specific prefix to avoid conflicts
    if (envType === 'bandit' || envType === 'nonstationary') {
      const toolPrefix = envType === 'nonstationary' ? 'ns_' : '';
      const numArms = getNumArms(envType);
      for (let i = 0; i < numArms; i++) {
        nar.tools.register({
          name: `${toolPrefix}pull_arm_${i}`,
          description: `Pull arm ${i}`,
          parameters: { type: 'object', properties: {} },
          execute: async () => ({ success: true, content: { arm: i } }),
        });
      }
    } else if (envType === 'gridworld') {
      const toolConfigs = [
        { name: 'move_up', dir: 0 },
        { name: 'move_right', dir: 1 },
        { name: 'move_down', dir: 2 },
        { name: 'move_left', dir: 3 },
      ];
      for (const tool of toolConfigs) {
        nar.tools.register({
          name: tool.name,
          description: tool.name,
          parameters: { type: 'object', properties: {} },
          execute: async () => ({ success: true, content: { dir: tool.dir } }),
        });
      }
    } else if (envType === 'catch') {
      const toolConfigs = [
        { name: 'catch_left', execute: async () => ({ success: true, content: { action: 0 } }) },
        { name: 'catch_stay', execute: async () => ({ success: true, content: { action: 1 } }) },
        { name: 'catch_right', execute: async () => ({ success: true, content: { action: 2 } }) },
      ];
      for (const tool of toolConfigs) {
        nar.tools.register({
          name: tool.name,
          description: tool.name,
          parameters: { type: 'object', properties: {} },
          execute: tool.execute,
        });
      }
    } else if (envType === 'snake') {
      const toolConfigs = [
        { name: 'snake_up', execute: async () => ({ success: true, content: { dir: 0 } }) },
        { name: 'snake_right', execute: async () => ({ success: true, content: { dir: 1 } }) },
        { name: 'snake_down', execute: async () => ({ success: true, content: { dir: 2 } }) },
        { name: 'snake_left', execute: async () => ({ success: true, content: { dir: 3 } }) },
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

    let episodeReward = 0;
    const episodeGameId = `${seed}-ep${ep}`;

    for (let step = 0; step < steps; step++) {
      const startTime = performance.now();
      let actionIdx: number;
      let stateId: string;
      let actionName: string;
      let predicted = 0.5;

      if (envType === 'gridworld') {
        const state = env.state();
        stateId = sanitizeStateId(`s_${state.row}_${state.col}`);
        actionIdx = baseline.selectAction(state);
        const actionNames = ['move_up', 'move_right', 'move_down', 'move_left'];
        actionName = actionNames[actionIdx] ?? `unknown_${actionIdx}`;
        const qValues = baseline.getQValues(state);
        const maxQ = Math.max(...qValues);
        const bestActions = qValues.map((q: number, i: number) => (q === maxQ ? i : -1)).filter((i: number) => i >= 0);
        const epsilon = (baseline as any).epsilon ?? 0.1;
        if (bestActions.includes(actionIdx)) {
          predicted = 1 - epsilon;
        } else {
          predicted = epsilon / (qValues.length - 1);
        }
      } else if (envType === 'catch') {
        const state = env.state();
        stateId = sanitizeStateId(state.paddleC + '-' + state.targetR + ',' + state.targetC);
        actionIdx = baseline.selectAction(state);
        const actionNames = ['catch_left', 'catch_stay', 'catch_right'];
        actionName = actionNames[actionIdx] ?? `unknown_${actionIdx}`;
        const qValues = baseline.getQValues(state);
        const maxQ = Math.max(...qValues);
        const bestActions = qValues.map((q: number, i: number) => (q === maxQ ? i : -1)).filter((i: number) => i >= 0);
        const epsilon = (baseline as any).epsilon ?? 0.1;
        if (bestActions.includes(actionIdx)) {
          predicted = 1 - epsilon;
        } else {
          predicted = epsilon / (qValues.length - 1);
        }
      } else if (envType === 'snake') {
        const state = env.state();
        stateId = sanitizeStateId(state.snake.map((s: { r: number; c: number }) => s.r + ',' + s.c).join(';') + '#' + state.dir);
        actionIdx = baseline.selectAction(state);
        const actionNames = ['snake_up', 'snake_right', 'snake_down', 'snake_left'];
        actionName = actionNames[actionIdx] ?? `unknown_${actionIdx}`;
        const qValues = baseline.getQValues(state);
        const maxQ = Math.max(...qValues);
        const bestActions = qValues.map((q: number, i: number) => (q === maxQ ? i : -1)).filter((i: number) => i >= 0);
        const epsilon = (baseline as any).epsilon ?? 0.1;
        if (bestActions.includes(actionIdx)) {
          predicted = 1 - epsilon;
        } else {
          predicted = epsilon / (qValues.length - 1);
        }
      } else {
        actionIdx = baseline.selectAction();
        stateId = sanitizeStateId(`bandit_state`);
        const toolPrefix = envType === 'nonstationary' ? 'ns_' : '';
        actionName = `${toolPrefix}pull_arm_${actionIdx}`;
        const counts = baseline.getCounts?.() ?? [];
        const total = counts.reduce((a: number, b: number) => a + b, 0);
        if (total > 0) {
          predicted = counts[actionIdx] / total;
        }
      }

      perception.perceive({ stateId, reward: 0 });

      const goalTerm = actionAdapter.buildGoalTerm({ name: actionName });
      await nar.tools.executeToolGoal(goalTerm);

      const { reward, terminal } = env.step(actionIdx);
      const nextState = env.state();
      const latencyMs = performance.now() - startTime;

      // Update baseline
      if (envType === 'gridworld' || envType === 'catch' || envType === 'snake') {
        baseline.update?.(stateId, actionIdx, reward, nextState, terminal);
      } else {
        baseline.update?.(actionIdx, reward);
      }

      const stateTerm = TermBuilder.atom(stateId);
      const actionTerm = operationTerm(actionName);
      rewardAdapter.processReward(stateTerm, actionTerm, reward);

      episodeReward += reward;

      // Record to BrierHarness
      brierHarness.record({
        arm: 'adapter',
        game: episodeGameId,
        stateId,
        action: actionName,
        predicted,
        observed: reward > 0 ? 1 : 0,
        reward,
        latencyMs,
        handover: false,
      });

      if (terminal) break;
    }
    rewards.push(episodeReward);
  }

  return rewards;
}

// Recording wrapper for native agents
class RecordingNativeAgentWrapper {
  constructor(
    private readonly agent: NativeSenarsAgent,
    private readonly harness: RLParityHarness,
    private readonly episodeGameId: string,
    private readonly envType: string
  ) {}

  async runEpisode(env: any, maxSteps: number): Promise<number> {
    // Reset agent state
    (this.agent as any).selector?.onEpisodeStart?.();
    (this.agent as any).lastState = null;
    (this.agent as any).lastAction = null;
    (this.agent as any).lastStateId = null;
    (this.agent as any).lastActionIdx = null;
    (this.agent as any).lastReward = 0;
    env.reset();

    let totalReward = 0;
    let stateId = this.getInitialStateId(env);

    for (let step = 0; step < maxSteps; step++) {
      const startTime = performance.now();

      // Perceive
      await this.agent.perception.perceive({ stateId, reward: 0 });

      // Reason
      await this.agent.nar.run((this.agent as any).maxDerivationsPerStep);

      // Act - use selector to get action
      const action = this.agent.selector.selectAction(stateId, this.agent.nar, this.agent.qStore, this.agent.actionAdapter);
      const actionName = this.agent.getActionName(action);
      const goalTerm = this.agent.actionAdapter.buildGoalTerm({ name: actionName });
      await this.agent.nar.tools.executeToolGoal(goalTerm);

      // Environment step
      const result = env.step(action);

      // Learn
      const actionTerm = operationTerm(actionName);
      const reward = this.agent.rewardForTruth(result.reward);

      if ((this.agent as any).useTDLearning) {
        const nextStateTerm = TermBuilder.atom(this.agent.getStateId(env));
        await this.agent.rewardAdapter.processRewardTD(
          TermBuilder.atom(stateId),
          actionTerm,
          reward,
          nextStateTerm,
          this.agent.getAvailableActions(env),
          result.terminal
        );
      } else if ((this.agent as any).creditFirstVisit?.()) {
        await this.agent.rewardAdapter.processReward(TermBuilder.atom(stateId), actionTerm, reward);
      }

      // Store for next TD update
      (this.agent as any).lastState = TermBuilder.atom(stateId);
      (this.agent as any).lastAction = actionTerm;
      (this.agent as any).lastStateId = stateId;
      (this.agent as any).lastActionIdx = action;
      (this.agent as any).lastReward = reward;

      // Notify selector
      this.agent.selector.onReward(stateId, action, result.reward);

      const latencyMs = performance.now() - startTime;
      totalReward += result.reward;

      // Record to BrierHarness
      const predicted = 0.7; // placeholder - would derive from NAR's belief strength
      this.harness.getBrierHarness().record({
        arm: 'native',
        game: this.episodeGameId,
        stateId: sanitizeStateId(stateId),
        action: actionName,
        predicted,
        observed: result.reward > 0 ? 1 : 0,
        reward: result.reward,
        latencyMs,
        handover: false,
      });

      if (result.terminal) break;

      stateId = this.agent.getStateId(env);
    }

    (this.agent as any).selector?.onEpisodeEnd?.();
    return totalReward;
  }

  private getInitialStateId(env: any): string {
    if (this.envType === 'gridworld') {
      const state = env.state();
      return sanitizeStateId(`s_${state.row}_${state.col}`);
    }
    return sanitizeStateId('bandit_state');
  }
}

// Create native agents with unique tool names to avoid registration conflicts
async function createRecordingNativeAgent(
  nar: NAR,
  envType: string,
  maxDerivationsPerStep: number
): Promise<NativeSenarsAgent> {
  const { BanditSelector, GridWorldSelector, NonStationarySelector } = await import('@senars/rl/impls/adapters/action');
  const { toolOk } = await import('@senars/types/engine');
  const { operationTerm } = await import('@senars/terms');

  let selector: any;
  let actionNames: string[];
  let rewardForTruth: (raw: number) => number;
  let getInitialStateId: (env: any) => string;
  let getStateId: (env: any) => string;
  let getActionName: (action: number) => string;
  let getAvailableActions: () => any[];

  switch (envType) {
    case 'bandit':
      selector = new BanditSelector({ numArms: 3, explorationRate: 0.2, rng: nar.rng });
      actionNames = ['bandit_pull_arm_0', 'bandit_pull_arm_1', 'bandit_pull_arm_2'];
      rewardForTruth = (raw: number) => raw;
      getInitialStateId = () => 'bandit_state';
      getStateId = () => 'bandit_state';
      getActionName = (action: number) => `bandit_pull_arm_${action}`;
      getAvailableActions = () => actionNames.map(name => operationTerm(name));
      break;
    case 'gridworld':
      selector = new GridWorldSelector({
        explorationRate: 0.3,
        explorationDecay: 0.99,
        explorationMin: 0.01,
        seed: nar.rng,
      });
      actionNames = ['move_up', 'move_right', 'move_down', 'move_left'];
      rewardForTruth = (raw: number) => (raw + 0.01) / 1.01;
      getInitialStateId = (env: any) => {
        const state = env.state();
        return `s_${state.row}_${state.col}`;
      };
      getStateId = (env: any) => {
        const state = env.state();
        return `s_${state.row}_${state.col}`;
      };
      getActionName = (action: number) => actionNames[action]! || `action_${action}`;
      getAvailableActions = () => actionNames.map(name => operationTerm(name));
      break;
    case 'nonstationary':
      selector = new NonStationarySelector({
        numArms: 2,
        changeDetectionThreshold: 0.3,
        explorationRate: 0.2,
        rng: nar.rng,
      });
      actionNames = ['ns_pull_arm_0', 'ns_pull_arm_1'];
      rewardForTruth = (raw: number) => raw;
      getInitialStateId = () => 'bandit_state';
      getStateId = () => 'bandit_state';
      getActionName = (action: number) => `ns_pull_arm_${action}`;
      getAvailableActions = () => actionNames.map(name => operationTerm(name));
      break;
    case 'catch':
      selector = new GridWorldSelector({
        explorationRate: 0.3,
        explorationDecay: 0.99,
        explorationMin: 0.01,
        seed: nar.rng,
      });
      actionNames = ['catch_left', 'catch_stay', 'catch_right'];
      rewardForTruth = (raw: number) => raw;
      getInitialStateId = (env: any) => {
        const state = env.state();
        return sanitizeStateId(state.paddleC + '-' + state.targetR + ',' + state.targetC);
      };
      getStateId = (env: any) => {
        const state = env.state();
        return sanitizeStateId(state.paddleC + '-' + state.targetR + ',' + state.targetC);
      };
      getActionName = (action: number) => actionNames[action]! || `action_${action}`;
      getAvailableActions = () => actionNames.map(name => operationTerm(name));
      break;
    case 'snake':
      selector = new GridWorldSelector({
        explorationRate: 0.3,
        explorationDecay: 0.99,
        explorationMin: 0.01,
        seed: nar.rng,
      });
      actionNames = ['snake_up', 'snake_right', 'snake_down', 'snake_left'];
      rewardForTruth = (raw: number) => raw;
      getInitialStateId = (env: any) => {
        const state = env.state();
        return sanitizeStateId(state.snake.map((s: { r: number; c: number }) => s.r + ',' + s.c).join(';') + '#' + state.dir);
      };
      getStateId = (env: any) => {
        const state = env.state();
        return sanitizeStateId(state.snake.map((s: { r: number; c: number }) => s.r + ',' + s.c).join(';') + '#' + state.dir);
      };
      getActionName = (action: number) => actionNames[action]! || `action_${action}`;
      getAvailableActions = () => actionNames.map(name => operationTerm(name));
      break;
    default:
      throw new Error(`Unknown environment type: ${envType}`);
  }

  const agent = new NativeSenarsAgent(nar, {
    selector,
    maxDerivationsPerStep,
    useTDLearning: true,
    gamma: 0.99,
  });

  // Register tools with unique names
  for (let i = 0; i < actionNames.length; i++) {
    const toolName = actionNames[i]!;
    const armIndex = i;
    let executeFn: any;
    if (envType === 'gridworld') {
      executeFn = async () => toolOk({ dir: armIndex });
    } else if (envType === 'catch') {
      executeFn = async () => toolOk({ action: armIndex });
    } else if (envType === 'snake') {
      executeFn = async () => toolOk({ dir: armIndex });
    } else {
      executeFn = async () => toolOk({ arm: armIndex });
    }
    nar.tools.register({
      name: toolName,
      description: toolName,
      parameters: { type: 'object', properties: {} },
      execute: executeFn,
    });
  }

  // Override methods
  (agent as any).getAvailableActions = getAvailableActions;
  (agent as any).getActionName = getActionName;
  (agent as any).getInitialStateId = getInitialStateId;
  (agent as any).getStateId = getStateId;
  (agent as any).rewardForTruth = rewardForTruth;

  return agent;
}

async function runNativeRecorded(
  harness: RLParityHarness,
  env: any,
  episodes: number,
  steps: number,
  envType: string,
  seed: number
): Promise<number[]> {
  const rewards: number[] = [];

  const config = (envType === 'gridworld' || envType === 'catch' || envType === 'snake') ? narConfigGridWorld : narConfig;

  for (let ep = 0; ep < episodes; ep++) {
    // Create a fresh NAR for each episode to avoid tool registration conflicts
    const nar = new NAR({ ...config, rng: mulberry32(seed + ep * 1000) });
    const episodeGameId = `${seed}-ep${ep}`;
    const maxDerivationsPerStep = (envType === 'gridworld' || envType === 'catch' || envType === 'snake') ? 3 : 3;

    const agent = await createRecordingNativeAgent(nar, envType, maxDerivationsPerStep);
    const wrapper = new RecordingNativeAgentWrapper(agent, harness, episodeGameId, envType);
    const episodeReward = await wrapper.runEpisode(env, steps);
    rewards.push(episodeReward);
  }

  return rewards;
}

async function runSingleConfig(
  envType: string,
  baselineType: string,
  mode: string,
  seed: number
): Promise<{ baselineRewards: number[]; senarsRewards: number[]; harness: RLParityHarness }> {
  const harness = new RLParityHarness({ seed, maxEpisodes: episodesPerSeed, maxStepsPerEpisode: stepsPerEpisode });

  let env: any;
  let baseline: any;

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
      baseline = createBaseline('epsilon-greedy', seed + 1000, 2);
      break;
    case 'catch':
      env = createGame('catch', seed);
      baseline = createBaseline(baselineType, seed + 1000);
      break;
    case 'snake':
      env = createGame('snake', seed);
      baseline = createBaseline(baselineType, seed + 1000);
      break;
  }

  let baselineRewards: number[];
  let senarsRewards: number[];

  const baselineName = getBaselineDisplayName(baselineType);

  if (mode === 'direct') {
    baselineRewards = await runDirectBaselineRecorded(harness, env, baseline, episodesPerSeed, stepsPerEpisode, envType, baselineName, mode, seed);
    senarsRewards = [];
  } else if (mode === 'adapter') {
    baselineRewards = await runDirectBaselineRecorded(harness, env, baseline, episodesPerSeed, stepsPerEpisode, envType, baselineName, mode, seed);
    senarsRewards = await runAdapterRecorded(harness, env, baseline, episodesPerSeed, stepsPerEpisode, envType, baselineName, seed);
  } else if (mode === 'native') {
    // Run baseline for comparison
    const baselineEnv = createGame(envType as any, seed);
    const numArms = getNumArms(envType);
    const baselineAgent = createBaseline(baselineType, seed + 2000, numArms);
    baselineRewards = await runDirectBaselineRecorded(harness, baselineEnv, baselineAgent, episodesPerSeed, stepsPerEpisode, envType, baselineName, mode, seed);
    senarsRewards = await runNativeRecorded(harness, env, episodesPerSeed, stepsPerEpisode, envType, seed);
  } else {
    throw new Error(`Unknown mode: ${mode}`);
  }

  return { baselineRewards, senarsRewards, harness };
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
  await fs.mkdir(outputDir, { recursive: true });

  console.log(`Starting RL Parity Experiment with Recording`);
  console.log(`  Environments: ${envs.join(', ')}`);
  console.log(`  Baselines: ${baselines.join(', ')}`);
  console.log(`  Modes: ${modes.join(', ')}`);
  console.log(`  Seeds per config: ${numSeeds}`);
  console.log(`  Episodes per seed: ${episodesPerSeed}`);
  console.log(`  Steps per episode: ${stepsPerEpisode}`);
  console.log(`  Output dir: ${outputDir}`);
  console.log('');

  const totalConfigs = envs.length * baselines.length * modes.length * numSeeds;
  console.log(`Total experiment configs: ${totalConfigs}`);
  console.log('');

  let completed = 0;
  let failed = 0;

  for (const envType of envs) {
    for (const baselineType of baselines) {
      // Skip incompatible baseline/env combinations
      if ((envType === 'bandit' || envType === 'nonstationary') && (baselineType === 'qlearning' || baselineType === 'sarsa' || baselineType === 'dqn' || baselineType === 'ppo')) {
        console.log(`Skipping ${baselineType} on ${envType} (incompatible)`);
        continue;
      }
      if ((envType === 'gridworld' || envType === 'catch' || envType === 'snake') && (baselineType === 'epsilon-greedy' || baselineType === 'ucb')) {
        console.log(`Skipping ${baselineType} on ${envType} (incompatible)`);
        continue;
      }
      if (envType === 'nonstationary' && baselineType !== 'epsilon-greedy') {
        console.log(`Skipping ${baselineType} on ${envType} (nonstationary only supports epsilon-greedy)`);
        continue;
      }

      for (const mode of modes) {
        if (mode === 'direct' && baselineType !== 'epsilon-greedy') continue;
        if (mode === 'adapter' && envType === 'nonstationary') continue;

        for (let seed = 0; seed < numSeeds; seed++) {
          completed++;
          console.log(`[${completed}/${totalConfigs}] Running: env=${envType} baseline=${baselineType} mode=${mode} seed=${seed}`);

          try {
            const { baselineRewards, senarsRewards, harness } = await runSingleConfig(envType, baselineType, mode, seed);

            // Write recorded data
            await harness.writeRecordedRun({
              env: envType,
              baseline: baselineType,
              mode,
              outputDir,
            });

            const metrics = computeMetrics(baselineRewards, senarsRewards);
            console.log(`  Baseline: ${metrics.avgBaselineReward.toFixed(3)} ± ${metrics.baselineStd.toFixed(3)}`);
            console.log(`  SeNARS:   ${metrics.avgSenarsReward.toFixed(3)} ± ${metrics.senarsStd.toFixed(3)}`);
            console.log(`  Ratio:    ${metrics.ratio.toFixed(3)}`);
          } catch (error) {
            failed++;
            console.error(`  FAILED: ${error}`);
          }
        }
      }
    }
  }

  console.log(`\n=== COMPLETE ===`);
  console.log(`Total configs attempted: ${completed}`);
  console.log(`Failed: ${failed}`);
  console.log(`Success: ${completed - failed}`);

  // Count JSONL files
  const files = await fs.readdir(outputDir);
  const jsonlFiles = files.filter(f => f.endsWith('.jsonl'));
  console.log(`JSONL files created: ${jsonlFiles.length}`);

  if (jsonlFiles.length < 240) {
    console.warn(`WARNING: Expected ≥240 JSONL files, got ${jsonlFiles.length}`);
    process.exit(1);
  }

  console.log('SUCCESS: P0-DATA persistence recording complete');
}

main().catch(console.error);