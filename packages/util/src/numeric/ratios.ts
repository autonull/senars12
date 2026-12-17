/**
 * Occupancy of a bounded resource in `0..1` — the AIKR pressure signal every
 * bounded container reports, so "how full is this" is answered the same way by
 * the bag, the link layer, and the pending-request queue.
 *
 * A non-positive `capacity` is an *unbounded* container. `unboundedOccupancy`
 * says what an unbounded container reports, and it is not one answer: a
 * container that has no admission check can never shed load, so it is fully
 * occupied (the default), whereas an unlimited *budget* dimension has nothing
 * to exhaust and is therefore unpressured (`0`).
 */
import { clamp01 } from './clamp';

export const occupancy = (used: number, capacity: number, unboundedOccupancy = 1): number =>
  capacity > 0 ? clamp01(used / capacity) : unboundedOccupancy;

/**
 * `num / den`, with the empty-denominator answer supplied rather than implied.
 *
 * Every rate in the system is "something over how much of it there was" — a hit
 * rate, an agreement rate, a mean loss — and a zero denominator is a real state
 * (no seeds, no writes yet, no preferences), not an error. What that state
 * *means* differs by question, so `empty` is a parameter: `0` for a rate with no
 * observations, `null` for "not measurable" where a number would be a lie.
 *
 * Expressed as {@link safeRatio} rather than left as eight open-coded
 * `total > 0 ? x / total : 0` ternaries, which is how the denominator guards came
 * to disagree three ways — some answered `0`, some returned the un-normalized
 * input, one answered `null`.
 */
export const safeRatio = (num: number, den: number, empty: number = 0): number =>
  den > 0 ? num / den : empty;

/**
 * `num / max(floor, den)` — the ratio whose denominator is a *population*, not a
 * guard.
 *
 * Distinct from {@link safeRatio} on purpose, because the two disagree and both
 * are right. A rate over a population it cannot exceed — a share of slots used,
 * a fraction of options carrying mass — divides by how many there could have
 * been, and answers `0` when there are none. {@link safeRatio} instead treats a
 * non-positive denominator as "unmeasurable" and hands back `empty`. Folding
 * the floor into `safeRatio` would silently turn every unmeasurable rate into
 * zero; folding these into open-coded `Math.max(1, den)` leaves the shared
 * vocabulary with a hole in it that each new rate re-invents.
 */
export const flooredRatio = (num: number, den: number, floor = 1): number =>
  num / Math.max(floor, den);

/** `count` per second over `elapsedMs` — the one rate a benchmark reports. */
export const perSecond = (count: number, elapsedMs: number, empty: number = 0): number =>
  safeRatio(count * 1000, elapsedMs, empty);