/**
 * Tiny MLP for deep RL baselines (DQN, PPO) — pure TypeScript, no TensorFlow.
 *
 * Two-layer tanh network with manual backprop and Adam. Deliberately minimal:
 * baseline-scale state/action spaces (GridWorld) need nothing more, and the
 * parity harness requires seeded determinism that a hand-rolled net keeps
 * exactly. TensorFlow.js stays in `@senars/lm` (offline reward-head training)
 * and out of the RL runtime.
 */

import type { GridWorldState } from '@senars/game/impls/GridWorldGame';
import type { SeededRNG } from '@senars/util/random';

export interface MlpParams {
  W1: number[][];
  b1: number[];
  W2: number[][];
  b2: number[];
}

export type MlpGrads = MlpParams;

export interface MlpTrainState {
  params: MlpParams;
  moments: MlpParams;
  velocities: MlpParams;
  t: number;
}

const cloneMatrix = (m: number[][]): number[][] => m.map((row) => [...row]);
const cloneParams = (p: MlpParams): MlpParams => ({
  W1: cloneMatrix(p.W1),
  b1: [...p.b1],
  W2: cloneMatrix(p.W2),
  b2: [...p.b2],
});
const zeroMatrix = (rows: number, cols: number): number[][] =>
  Array.from({ length: rows }, () => new Array(cols).fill(0));

/** Add `g` into accumulator `acc` elementwise, in place. */
export function addGradsInto(acc: MlpGrads, g: MlpGrads): void {
  for (let i = 0; i < acc.W1.length; i++)
    for (let j = 0; j < acc.W1[i]!.length; j++) acc.W1[i]![j]! += g.W1[i]![j]!;
  for (let j = 0; j < acc.b1.length; j++) acc.b1[j]! += g.b1[j]!;
  for (let i = 0; i < acc.W2.length; i++)
    for (let j = 0; j < acc.W2[i]!.length; j++) acc.W2[i]![j]! += g.W2[i]![j]!;
  for (let j = 0; j < acc.b2.length; j++) acc.b2[j]! += g.b2[j]!;
}

export class Mlp {
  private W1: number[][];
  private b1: number[];
  private W2: number[][];
  private b2: number[];
  private mW1: number[][];
  private mb1: number[];
  private mW2: number[][];
  private mb2: number[];
  private vW1: number[][];
  private vb1: number[];
  private vW2: number[][];
  private vb2: number[];
  private t = 0;

  constructor(
    readonly inputDim: number,
    readonly hiddenDim: number,
    readonly outputDim: number,
    rng: SeededRNG
  ) {
    const bound1 = Math.sqrt(6 / (inputDim + hiddenDim));
    const bound2 = Math.sqrt(6 / (hiddenDim + outputDim));
    const uniform = (bound: number): number => (rng.next() * 2 - 1) * bound;
    this.W1 = Array.from({ length: inputDim }, () =>
      Array.from({ length: hiddenDim }, () => uniform(bound1))
    );
    this.b1 = new Array(hiddenDim).fill(0);
    this.W2 = Array.from({ length: hiddenDim }, () =>
      Array.from({ length: outputDim }, () => uniform(bound2))
    );
    this.b2 = new Array(outputDim).fill(0);
    this.mW1 = zeroMatrix(inputDim, hiddenDim);
    this.mb1 = new Array(hiddenDim).fill(0);
    this.mW2 = zeroMatrix(hiddenDim, outputDim);
    this.mb2 = new Array(outputDim).fill(0);
    this.vW1 = zeroMatrix(inputDim, hiddenDim);
    this.vb1 = new Array(hiddenDim).fill(0);
    this.vW2 = zeroMatrix(hiddenDim, outputDim);
    this.vb2 = new Array(outputDim).fill(0);
  }

  forward(x: readonly number[]): { hidden: number[]; output: number[] } {
    const hidden = this.b1.map((b, j) => {
      let sum = b;
      for (let i = 0; i < this.inputDim; i++) sum += x[i]! * this.W1[i]![j]!;
      return Math.tanh(sum);
    });
    const output = this.b2.map((b, k) => {
      let sum = b;
      for (let j = 0; j < this.hiddenDim; j++) sum += hidden[j]! * this.W2[j]![k]!;
      return sum;
    });
    return { hidden, output };
  }

  predict(x: readonly number[]): number[] {
    return this.forward(x).output;
  }

  zeroGrads(): MlpGrads {
    return {
      W1: zeroMatrix(this.inputDim, this.hiddenDim),
      b1: new Array(this.hiddenDim).fill(0),
      W2: zeroMatrix(this.hiddenDim, this.outputDim),
      b2: new Array(this.outputDim).fill(0),
    };
  }

  /** Backpropagate `dOutput` (dLoss/dOutput) to parameter gradients. */
  gradients(x: readonly number[], hidden: readonly number[], dOutput: readonly number[]): MlpGrads {
    const W2g = hidden.map((h) => dOutput.map((d) => h * d));
    const dh = Array.from({ length: this.hiddenDim }, (_, j) => {
      let sum = 0;
      for (let k = 0; k < this.outputDim; k++) sum += dOutput[k]! * this.W2[j]![k]!;
      return sum * (1 - hidden[j]! * hidden[j]!);
    });
    return {
      W1: x.map((xi) => dh.map((d) => xi * d)),
      b1: [...dh],
      W2: W2g,
      b2: [...dOutput],
    };
  }

  /** One Adam step (bias-corrected) over all parameters. */
  applyGradients(g: MlpGrads, lr: number): void {
    this.t++;
    const beta1 = 0.9;
    const beta2 = 0.999;
    const eps = 1e-8;
    const bc1 = 1 - beta1 ** this.t;
    const bc2 = 1 - beta2 ** this.t;
    const adam = (p: number, grad: number, m: number, v: number): [number, number, number] => {
      const m2 = beta1 * m + (1 - beta1) * grad;
      const v2 = beta2 * v + (1 - beta2) * grad * grad;
      return [p - (lr * (m2 / bc1)) / (Math.sqrt(v2 / bc2) + eps), m2, v2];
    };
    for (let i = 0; i < this.W1.length; i++)
      for (let j = 0; j < this.W1[i]!.length; j++) {
        const [p, m, v] = adam(this.W1[i]![j]!, g.W1[i]![j]!, this.mW1[i]![j]!, this.vW1[i]![j]!);
        this.W1[i]![j] = p;
        this.mW1[i]![j] = m;
        this.vW1[i]![j] = v;
      }
    for (let j = 0; j < this.b1.length; j++) {
      const [p, m, v] = adam(this.b1[j]!, g.b1[j]!, this.mb1[j]!, this.vb1[j]!);
      this.b1[j] = p;
      this.mb1[j] = m;
      this.vb1[j] = v;
    }
    for (let i = 0; i < this.W2.length; i++)
      for (let j = 0; j < this.W2[i]!.length; j++) {
        const [p, m, v] = adam(this.W2[i]![j]!, g.W2[i]![j]!, this.mW2[i]![j]!, this.vW2[i]![j]!);
        this.W2[i]![j] = p;
        this.mW2[i]![j] = m;
        this.vW2[i]![j] = v;
      }
    for (let j = 0; j < this.b2.length; j++) {
      const [p, m, v] = adam(this.b2[j]!, g.b2[j]!, this.mb2[j]!, this.vb2[j]!);
      this.b2[j] = p;
      this.mb2[j] = m;
      this.vb2[j] = v;
    }
  }

  getParams(): MlpParams {
    return { W1: cloneMatrix(this.W1), b1: [...this.b1], W2: cloneMatrix(this.W2), b2: [...this.b2] };
  }

  setParams(p: MlpParams): void {
    const c = cloneParams(p);
    this.W1 = c.W1;
    this.b1 = c.b1;
    this.W2 = c.W2;
    this.b2 = c.b2;
  }

  /** Full training state (params + Adam moments) for exact checkpoint/restore. */
  getTrainState(): MlpTrainState {
    return {
      params: this.getParams(),
      moments: { W1: cloneMatrix(this.mW1), b1: [...this.mb1], W2: cloneMatrix(this.mW2), b2: [...this.mb2] },
      velocities: { W1: cloneMatrix(this.vW1), b1: [...this.vb1], W2: cloneMatrix(this.vW2), b2: [...this.vb2] },
      t: this.t,
    };
  }

  setTrainState(s: MlpTrainState): void {
    this.setParams(s.params);
    this.mW1 = cloneMatrix(s.moments.W1);
    this.mb1 = [...s.moments.b1];
    this.mW2 = cloneMatrix(s.moments.W2);
    this.mb2 = [...s.moments.b2];
    this.vW1 = cloneMatrix(s.velocities.W1);
    this.vb1 = [...s.velocities.b1];
    this.vW2 = cloneMatrix(s.velocities.W2);
    this.vb2 = [...s.velocities.b2];
    this.t = s.t;
  }
}

/** Fixed 6-dim scaled-coordinate encoding of a GridWorld state for the deep baselines. */
export function gridWorldFeatures(state: GridWorldState): number[] {
  const s = 10;
  return [
    state.row / s,
    state.col / s,
    state.goalRow / s,
    state.goalCol / s,
    (state.row - state.goalRow) / s,
    (state.col - state.goalCol) / s,
  ];
}
