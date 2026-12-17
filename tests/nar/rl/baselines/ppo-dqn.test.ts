import { GridWorldGame } from '@senars/game/impls/GridWorldGame';
import {
  BASELINE_ARM_CONFIGS,
  createBaselineAlgorithm,
  DQN,
  PPO,
  runBaselineArm,
} from '@senars/rl';
import { SeededRNG } from '@senars/util/random';
import { describe, expect, it } from 'vitest';

const GRID = ['S...', '.#..', '..#.', '...G'];

const mean = (xs: number[]): number => xs.reduce((a, b) => a + b, 0) / xs.length;

const randomMeanReward = (episodes = 50): number => {
  const rng = new SeededRNG(11);
  const rewards: number[] = [];
  for (let ep = 0; ep < episodes; ep++) {
    const game = new GridWorldGame({ grid: GRID, seed: ep });
    game.reset();
    let total = 0;
    for (let step = 0; step < 30; step++) {
      const legal = game.legalActions(game.state());
      const outcome = game.step(legal[Math.floor(rng.next() * legal.length)]!);
      total += outcome.reward;
      if (outcome.terminal) break;
    }
    rewards.push(total);
  }
  return mean(rewards);
};

/** Greedy evaluation on fresh seeds (no exploration, no learning). */
const evalGreedy = (
  greedyAction: (state: ReturnType<GridWorldGame['state']>) => number,
  episodes = 30
): number => {
  const rewards: number[] = [];
  for (let ep = 0; ep < episodes; ep++) {
    const game = new GridWorldGame({ grid: GRID, seed: 500 + ep });
    game.reset();
    let total = 0;
    for (let step = 0; step < 30; step++) {
      const outcome = game.step(greedyAction(game.state()) as never);
      total += outcome.reward;
      if (outcome.terminal) break;
    }
    rewards.push(total);
  }
  return mean(rewards);
};

describe('Deep RL baselines (DQN, PPO)', () => {
  it('DQN learns GridWorld above random', async () => {
    const agent = new DQN({ gamma: 0.99, epsilon: 0.1, seed: 7 });
    for (let ep = 0; ep < 400; ep++) {
      await agent.runEpisode(new GridWorldGame({ grid: GRID, seed: ep }), 30);
    }
    const trained = evalGreedy((s) => agent.greedyAction(s));
    expect(trained).toBeGreaterThan(randomMeanReward() + 0.3);
    expect(agent.getMetrics().totalSteps).toBeGreaterThan(0);
  });

  it('PPO learns GridWorld above random', async () => {
    const agent = new PPO({ gamma: 0.99, seed: 7, hiddenDim: 64, learningRate: 0.01 });
    for (let ep = 0; ep < 400; ep++) {
      await agent.runEpisode(new GridWorldGame({ grid: GRID, seed: ep }), 30);
    }
    const trained = evalGreedy((s) => agent.greedyAction(s));
    expect(trained).toBeGreaterThan(randomMeanReward() + 0.3);
    expect(agent.getMetrics().totalSteps).toBeGreaterThan(0);
  });

  it('both are seeded-deterministic', () => {
    const game = new GridWorldGame({ grid: GRID, seed: 1 });
    const start = game.state();
    const dqnA = new DQN({ gamma: 0.99, epsilon: 0.1, seed: 3 });
    const dqnB = new DQN({ gamma: 0.99, epsilon: 0.1, seed: 3 });
    expect(dqnA.greedyAction(start)).toBe(dqnB.greedyAction(start));
    expect(dqnA.selectAction(start)).toBe(dqnB.selectAction(start));

    const ppoA = new PPO({ gamma: 0.99, seed: 3 });
    const ppoB = new PPO({ gamma: 0.99, seed: 3 });
    expect(ppoA.greedyAction(start)).toBe(ppoB.greedyAction(start));
    expect(ppoA.selectAction(start)).toBe(ppoB.selectAction(start));
  });

  it('state round-trip preserves greedy actions and metrics', async () => {
    const dqn = new DQN({ gamma: 0.99, epsilon: 0.1, seed: 5 });
    for (let ep = 0; ep < 20; ep++) {
      await dqn.runEpisode(new GridWorldGame({ grid: GRID, seed: ep }), 30);
    }
    const restored = new DQN({ gamma: 0.99, epsilon: 0.1, seed: 999 });
    restored.setState(dqn.getState());
    const start = new GridWorldGame({ grid: GRID, seed: 1 }).state();
    expect(restored.greedyAction(start)).toBe(dqn.greedyAction(start));
    expect(restored.getMetrics()).toEqual(dqn.getMetrics());

    const ppo = new PPO({ gamma: 0.99, seed: 5 });
    for (let ep = 0; ep < 20; ep++) {
      await ppo.runEpisode(new GridWorldGame({ grid: GRID, seed: ep }), 30);
    }
    const ppoRestored = new PPO({ gamma: 0.99, seed: 999 });
    ppoRestored.setState(ppo.getState());
    expect(ppoRestored.greedyAction(start)).toBe(ppo.greedyAction(start));
    expect(ppoRestored.getMetrics()).toEqual(ppo.getMetrics());
  });

  it('factory and arm configs expose dqn/ppo; runBaselineArm smoke', async () => {
    expect(BASELINE_ARM_CONFIGS['dqn']?.algorithm).toBe('dqn');
    expect(BASELINE_ARM_CONFIGS['ppo']?.algorithm).toBe('ppo');
    expect(createBaselineAlgorithm(BASELINE_ARM_CONFIGS['dqn']!)).toBeInstanceOf(DQN);
    expect(createBaselineAlgorithm(BASELINE_ARM_CONFIGS['ppo']!)).toBeInstanceOf(PPO);

    const habitat = new GridWorldGame({ grid: GRID, seed: 1 });
    const { rewards } = await runBaselineArm(BASELINE_ARM_CONFIGS['ppo']!, habitat, 3, 30);
    expect(rewards).toHaveLength(3);
  });
});
