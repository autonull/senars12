import { Truth } from '@senars/kernel/truth';

export type Desire = Truth;

export const Desire = {
  /** f = desirability, c = confidence. Stored in goal bags only (Bench 3). */
  create: (value: number, confidence: number): Desire => Truth.create(value, confidence),
} as const;
