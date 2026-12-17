import { clamp } from './clamp';

/** Logistic function; the single sigmoid used by scoring and gradient descent. */
export const sigmoid = (z: number): number => 1 / (1 + Math.exp(-z));

/**
 * Move `fraction` of the way from `from` toward `to`.
 *
 * The step form and the convex-combination form are the same algebra written
 * twice, and which one a line uses says nothing about the policy: an RL update
 * and a Q-belief write are both "trust the new sample this much".
 */
export const lerp = (from: number, to: number, fraction: number): number =>
  from + (to - from) * fraction;

/**
 * `1 - exp(-x / scale)` — how much of a thing `x` has been seen, saturating at 1.
 * Visit-count confidence and drive intensity are the same curve over different
 * units; {@link decayCurve} is its inverse.
 */
export const saturationRamp = (x: number, scale: number): number =>
  scale > 0 ? 1 - Math.exp(-x / scale) : x > 0 ? 1 : 0;

/**
 * `initial · exp(-rate · elapsed)` — how much of a confidence survives `elapsed`
 * units of time. The inverse of {@link saturationRamp}: where that answers "how
 * much have I seen", this answers "how much do I still hold".
 */
export const decayCurve = (initial: number, rate: number, elapsed: number): number =>
  initial * Math.exp(-rate * elapsed);

/**
 * `value · (1 − rate)` — what survives one forgetting step. The retention
 * algebra: every container that ages a weight out of existence composes this
 * same factor, so a rate means the same thing in the bag, the link layer, the
 * concept graph and a drive.
 *
 * Related but distinct from {@link decayCurve}, which answers "how much of a
 * confidence survives `elapsed` units of time" and is the only exponential
 * form in the tree. Composing `retain` `n` times is the discrete equivalent.
 */
export const retain = (value: number, rate: number): number => value * (1 - rate);

/**
 * A rate annealing toward a floor: `clamp(value · survival, floor, ceiling)` —
 * the shape of every exploration schedule that decays and then refuses to decay
 * further. The counterpart of {@link retain}: a schedule is configured by what
 * fraction *survives* each episode, while a forgetting step is configured by
 * what fraction is *lost*, and the two schedules each spelled the multiply and
 * the floor out themselves.
 */
export const anneal = (value: number, survival: number, floor = 0, ceiling = 1): number =>
  clamp(value * survival, floor, ceiling);

/**
 * `value · rate` — the amount one forgetting step removes. The deduction
 * algebra, the exact complement of {@link retain}: a model that reports what
 * it subtracts must not also scale by the survivor.
 */
export const forget = (value: number, rate: number): number => value * rate;