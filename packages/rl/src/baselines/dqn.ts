/**
 * DQN baseline — deep Q-network over the shared tiny MLP (`mlp.ts`), same
 * episodic contract as QLearning/SARSA (`selectAction`/`update`/`runEpisode`)
 * so arena and parity code treat it interchangeably. Experience replay +
 * periodic target-network sync; pure TS, seeded-deterministic.
 */

import type { GridAction, GridWorldState } from '@senars/game/impls/GridWorldGame';
import { SeededRNG } from '@senars/util/random';
import type { EpisodeGame } from '../types';
import { Mlp, addGradsInto, gridWorldFeatures, type MlpTrainState } from './mlp';

export interface DQNConfig {
  gamma: number;
  epsilon: number;
  seed: number;
  hiddenDim?: number;
  learningRate?: number;
  batchSize?: number;
  bufferCapacity?: number;
  targetSyncEvery?: number;
}

export interface DQNTransition {
  x: number[];
  action: GridAction;
  reward: number;
  nextX: number[];
  done: boolean;
}

export interface DQNState {
  online: MlpTrainState;
  target: MlpTrainState;
  buffer: DQNTransition[];
  totalSteps: number;
  totalReward: number;
  stepsSinceSync: number;
  rngState: number;
}

export interface DQNMetrics {
  avgReward: number;
  totalSteps: number;
  totalReward: number;
}

const NUM_ACTIONS = 4;

export class DQN {
  private readonly rng: SeededRNG;
  private readonly online: Mlp;
  private readonly target: Mlp;
  private buffer: DQNTransition[] = [];
  private totalSteps = 0;
  private totalReward = 0;
  private stepsSinceSync = 0;
  private readonly hiddenDim: number;
  private readonly learningRate: number;
  private readonly batchSize: number;
  private readonly bufferCapacity: number;
  private readonly targetSyncEvery: number;

  constructor(private readonly config: DQNConfig) {
    this.rng = new SeededRNG(config.seed);
    this.hiddenDim = config.hiddenDim ?? 32;
    this.learningRate = config.learningRate ?? 0.005;
    this.batchSize = config.batchSize ?? 16;
    this.bufferCapacity = config.bufferCapacity ?? 10_000;
    this.targetSyncEvery = config.targetSyncEvery ?? 100;
    this.online = new Mlp(6, this.hiddenDim, NUM_ACTIONS, this.rng);
    this.target = new Mlp(6, this.hiddenDim, NUM_ACTIONS, this.rng);
    this.target.setParams(this.online.getParams());
  }

  selectAction(state: GridWorldState): GridAction {
    if (this.rng.next() < this.config.epsilon) {
      return this.rng.nextInt(NUM_ACTIONS) as GridAction;
    }
    return this.greedyAction(state);
  }

  greedyAction(state: GridWorldState): GridAction {
    const q = this.online.predict(gridWorldFeatures(state));
    let best = 0;
    for (let a = 1; a < NUM_ACTIONS; a++) if (q[a]! > q[best]!) best = a;
    return best as GridAction;
  }

  update(
    state: GridWorldState,
    action: GridAction,
    reward: number,
    nextState: GridWorldState,
    _nextAction: GridAction | undefined,
    done: boolean
  ): void {
    this.buffer.push({
      x: gridWorldFeatures(state),
      action,
      reward,
      nextX: gridWorldFeatures(nextState),
      done,
    });
    if (this.buffer.length > this.bufferCapacity) this.buffer.shift();
    this.totalSteps++;
    this.totalReward += reward;

    if (this.buffer.length >= this.batchSize) this.trainBatch();
    this.stepsSinceSync++;
    if (this.stepsSinceSync >= this.targetSyncEvery) {
      this.target.setParams(this.online.getParams());
      this.stepsSinceSync = 0;
    }
  }

  private trainBatch(): void {
    const acc = this.online.zeroGrads();
    for (let i = 0; i < this.batchSize; i++) {
      const t = this.buffer[this.rng.nextInt(this.buffer.length)]!;
      const { hidden, output } = this.online.forward(t.x);
      const targetVec = [...output];
      const nextMax = t.done ? 0 : Math.max(...this.target.predict(t.nextX));
      targetVec[t.action] = t.reward + this.config.gamma * nextMax;
      const dOutput = output.map((v, j) => (2 * (v - targetVec[j]!)) / this.batchSize);
      addGradsInto(acc, this.online.gradients(t.x, hidden, dOutput));
    }
    this.online.applyGradients(acc, this.learningRate);
  }

  getMetrics(): DQNMetrics {
    return {
      avgReward: this.totalSteps > 0 ? this.totalReward / this.totalSteps : 0,
      totalSteps: this.totalSteps,
      totalReward: this.totalReward,
    };
  }

  getState(): DQNState {
    return {
      online: this.online.getTrainState(),
      target: this.target.getTrainState(),
      buffer: this.buffer.map((t) => ({ ...t, x: [...t.x], nextX: [...t.nextX] })),
      totalSteps: this.totalSteps,
      totalReward: this.totalReward,
      stepsSinceSync: this.stepsSinceSync,
      rngState: this.rng.getState(),
    };
  }

  setState(state: DQNState): void {
    this.online.setTrainState(state.online);
    this.target.setTrainState(state.target);
    this.buffer = state.buffer.map((t) => ({ ...t, x: [...t.x], nextX: [...t.nextX] }));
    this.totalSteps = state.totalSteps;
    this.totalReward = state.totalReward;
    this.stepsSinceSync = state.stepsSinceSync;
    this.rng.setState(state.rngState);
  }

  runEpisode(env: EpisodeGame<GridWorldState, GridAction>, maxSteps: number = 100): number {
    let episodeReward = 0;
    env.reset();
    let state = env.state();
    let action = this.selectAction(state);
    for (let i = 0; i < maxSteps; i++) {
      const { reward, terminal } = env.step(action);
      const nextState = env.state();
      const nextAction = terminal ? undefined : this.selectAction(nextState);
      this.update(state, action, reward, nextState, nextAction, terminal);
      episodeReward += reward;
      state = nextState;
      action = nextAction!;
      if (terminal) break;
    }
    return episodeReward;
  }
}
