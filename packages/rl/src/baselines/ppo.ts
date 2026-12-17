/**
 * PPO baseline — clipped-surrogate policy gradient over the shared tiny MLP
 * (`mlp.ts`), same episodic contract as QLearning/SARSA. On-policy rollouts
 * fill at `selectAction` (action sampled from π, logp/value recorded) and
 * complete at `update`; learning runs at episode end (or rollout-length
 * truncation) with GAE advantages, advantage normalization, clipped epochs,
 * entropy bonus and a separate value net. Pure TS, seeded-deterministic.
 */

import type { GridAction, GridWorldState } from '@senars/game/impls/GridWorldGame';
import { SeededRNG, shuffleInPlace } from '@senars/util/random';
import type { EpisodeGame } from '../types';
import { Mlp, addGradsInto, gridWorldFeatures, type MlpTrainState } from './mlp';

export interface PPOConfig {
  gamma: number;
  seed: number;
  hiddenDim?: number;
  learningRate?: number;
  clipEpsilon?: number;
  epochs?: number;
  minibatchSize?: number;
  gaeLambda?: number;
  entropyCoef?: number;
  valueCoef?: number;
  rolloutLength?: number;
}

export interface RolloutEntry {
  x: number[];
  action: GridAction;
  logp: number;
  value: number;
  reward: number;
  nextValue: number;
  done: boolean;
  filled: boolean;
}

export interface PPOState {
  policy: MlpTrainState;
  value: MlpTrainState;
  buffer: RolloutEntry[];
  totalSteps: number;
  totalReward: number;
  rngState: number;
}

export interface PPOMetrics {
  avgReward: number;
  totalSteps: number;
  totalReward: number;
}

const NUM_ACTIONS = 4;

const softmax = (logits: readonly number[]): number[] => {
  const max = Math.max(...logits);
  const exps = logits.map((z) => Math.exp(z - max));
  const sum = exps.reduce((a, b) => a + b, 0);
  return exps.map((e) => e / sum);
};

export class PPO {
  private readonly rng: SeededRNG;
  private readonly policy: Mlp;
  private readonly valueNet: Mlp;
  private buffer: RolloutEntry[] = [];
  private totalSteps = 0;
  private totalReward = 0;
  private readonly learningRate: number;
  private readonly clipEpsilon: number;
  private readonly epochs: number;
  private readonly minibatchSize: number;
  private readonly gaeLambda: number;
  private readonly entropyCoef: number;
  private readonly valueCoef: number;
  private readonly rolloutLength: number;

  constructor(private readonly config: PPOConfig) {
    this.rng = new SeededRNG(config.seed);
    const hiddenDim = config.hiddenDim ?? 32;
    this.learningRate = config.learningRate ?? 0.003;
    this.clipEpsilon = config.clipEpsilon ?? 0.2;
    this.epochs = config.epochs ?? 4;
    this.minibatchSize = config.minibatchSize ?? 256;
    this.gaeLambda = config.gaeLambda ?? 0.95;
    this.entropyCoef = config.entropyCoef ?? 0.01;
    this.valueCoef = config.valueCoef ?? 0.5;
    this.rolloutLength = config.rolloutLength ?? 1024;
    this.policy = new Mlp(6, hiddenDim, NUM_ACTIONS, this.rng);
    this.valueNet = new Mlp(6, hiddenDim, 1, this.rng);
  }

  selectAction(state: GridWorldState): GridAction {
    const x = gridWorldFeatures(state);
    const probs = softmax(this.policy.predict(x));
    let r = this.rng.next();
    let action = NUM_ACTIONS - 1;
    for (let a = 0; a < NUM_ACTIONS; a++) {
      r -= probs[a]!;
      if (r <= 0) {
        action = a;
        break;
      }
    }
    this.buffer.push({
      x,
      action: action as GridAction,
      logp: Math.log(Math.max(probs[action]!, 1e-12)),
      value: this.valueNet.predict(x)[0]!,
      reward: 0,
      nextValue: 0,
      done: false,
      filled: false,
    });
    return action as GridAction;
  }

  greedyAction(state: GridWorldState): GridAction {
    const logits = this.policy.predict(gridWorldFeatures(state));
    let best = 0;
    for (let a = 1; a < NUM_ACTIONS; a++) if (logits[a]! > logits[best]!) best = a;
    return best as GridAction;
  }

  update(
    state: GridWorldState,
    action: GridAction,
    reward: number,
    nextState: GridWorldState,
    done: boolean
  ): void {
    void state;
    void action;
    const entry = this.buffer.find((e) => !e.filled);
    if (!entry) throw new Error('PPO update without a preceding selectAction');
    entry.reward = reward;
    entry.done = done;
    entry.nextValue = done ? 0 : this.valueNet.predict(gridWorldFeatures(nextState))[0]!;
    entry.filled = true;
    this.totalSteps++;
    this.totalReward += reward;

    const filledCount = this.buffer.filter((e) => e.filled).length;
    if (done || filledCount >= this.rolloutLength) this.learn();
  }

  private learn(): void {
    const filled = this.buffer.filter((e) => e.filled);
    if (filled.length === 0) {
      // console.log('[PPO learn] no filled entries, skipping');
      return;
    }
    // console.log(`[PPO learn] filled=${filled.length}, rolloutLength=${this.rolloutLength}`);

    // GAE advantages + returns.
    const advantages = new Array<number>(filled.length).fill(0);
    let adv = 0;
    for (let i = filled.length - 1; i >= 0; i--) {
      const e = filled[i]!;
      const delta = e.reward + this.config.gamma * e.nextValue * (e.done ? 0 : 1) - e.value;
      adv = delta + this.config.gamma * this.gaeLambda * (e.done ? 0 : 1) * adv;
      advantages[i] = adv;
    }
    const returns = filled.map((e, i) => advantages[i]! + e.value);
    const mean = advantages.reduce((a, b) => a + b, 0) / advantages.length;
    const variance =
      advantages.reduce((a, b) => a + (b - mean) ** 2, 0) / advantages.length;
    const std = Math.sqrt(variance) || 1;
    const normalized = advantages.map((a) => (a - mean) / std);

    const indices = filled.map((_, i) => i);
    for (let epoch = 0; epoch < this.epochs; epoch++) {
      shuffleInPlace(indices, this.rng.source);
      for (let start = 0; start < indices.length; start += this.minibatchSize) {
        const batch = indices.slice(start, start + this.minibatchSize);
        const policyAcc = this.policy.zeroGrads();
        const valueAcc = this.valueNet.zeroGrads();
        for (const i of batch) {
          const e = filled[i]!;
          const advantage = normalized[i]!;
          const { hidden, output: logits } = this.policy.forward(e.x);
          const probs = softmax(logits);
          const logpNew = Math.log(Math.max(probs[e.action]!, 1e-12));
          const ratio = Math.exp(logpNew - e.logp);
          const clipped =
            (advantage > 0 && ratio > 1 + this.clipEpsilon) ||
            (advantage < 0 && ratio < 1 - this.clipEpsilon);
          const entropy = -probs.reduce((sum, p) => sum + p * Math.log(Math.max(p, 1e-12)), 0);
          const dLogits = probs.map((p, j) => {
            const surrogate = clipped ? 0 : -advantage * ratio * ((j === e.action ? 1 : 0) - p);
            // entropy bonus gradient: +c * p * (H - log p) for gradient ascent on entropy
            const entropyGrad = this.entropyCoef * p * (entropy - Math.log(Math.max(p, 1e-12)));
            return (surrogate + entropyGrad) / batch.length;
          });
          addGradsInto(policyAcc, this.policy.gradients(e.x, hidden, dLogits));

          const vOut = this.valueNet.forward(e.x);
          const dValue = [
            (this.valueCoef * 2 * (vOut.output[0]! - returns[i]!)) / batch.length,
          ];
          addGradsInto(valueAcc, this.valueNet.gradients(e.x, vOut.hidden, dValue));
        }
        this.policy.applyGradients(policyAcc, this.learningRate);
        this.valueNet.applyGradients(valueAcc, this.learningRate);
      }
    }
    // Keep any trailing unfilled entry (next state already selected).
    this.buffer = this.buffer.filter((e) => !e.filled);
  }

  getMetrics(): PPOMetrics {
    return {
      avgReward: this.totalSteps > 0 ? this.totalReward / this.totalSteps : 0,
      totalSteps: this.totalSteps,
      totalReward: this.totalReward,
    };
  }

  getState(): PPOState {
    return {
      policy: this.policy.getTrainState(),
      value: this.valueNet.getTrainState(),
      buffer: this.buffer.map((e) => ({ ...e, x: [...e.x] })),
      totalSteps: this.totalSteps,
      totalReward: this.totalReward,
      rngState: this.rng.getState(),
    };
  }

  setState(state: PPOState): void {
    this.policy.setTrainState(state.policy);
    this.valueNet.setTrainState(state.value);
    this.buffer = state.buffer.map((e) => ({ ...e, x: [...e.x] }));
    this.totalSteps = state.totalSteps;
    this.totalReward = state.totalReward;
    this.rng.setState(state.rngState);
  }

  runEpisode(env: EpisodeGame<GridWorldState, GridAction>, maxSteps: number = 100): number {
    let episodeReward = 0;
    env.reset();
    let state = env.state();
    for (let i = 0; i < maxSteps; i++) {
      const action = this.selectAction(state);
      const { reward, terminal } = env.step(action);
      const nextState = env.state();
      this.update(state, action, reward, nextState, terminal);
      episodeReward += reward;
      state = nextState;
      if (terminal) break;
    }
    return episodeReward;
  }
}
