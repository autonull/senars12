import { safeRatio } from './ratios';
import { clamp01 } from './clamp';

/** Sum of a projection — the numerator half of every {@link safeRatio}. */
export const sumBy = <T>(
  items: Iterable<T>,
  value: (item: T) => number = (item) => item as unknown as number
): number => {
  let total = 0;
  for (const item of items) total += value(item);
  return total;
};

/**
 * Arithmetic mean over a projection — {@link safeRatio} with the count as
 * denominator, counted in the same pass rather than read off `items.length`, so
 * a container's own values (`map.values()`, a ring's items) can be averaged
 * without being materialized into an array first.
 */
export const meanOf = <T>(
  items: Iterable<T>,
  value: (item: T) => number,
  empty: number = 0
): number => {
  let total = 0;
  let count = 0;
  for (const item of items) {
    total += value(item);
    count++;
  }
  return safeRatio(total, count, empty);
};

export const safeDiv = (num: number, den: number): number => clamp01(safeRatio(num, den));

/**
 * Rescale values so they sum to 1. `empty` is returned when they cannot — the
 * non-positive total is what a caller must decide about, because "no weight
 * anywhere" means either "leave the input alone" or "distribute nothing", and
 * those are different answers to different questions.
 */
export const normalizeToSum = <T>(
  items: readonly T[],
  value: (item: T) => number,
  empty: readonly number[] = []
): readonly number[] =>
  renormalize<number>(
    items as readonly number[],
    value as (item: number) => number,
    (_, share) => share,
    empty
  );

/**
 * Rescale each item *in place of its mass* so the masses sum to 1, keeping the
 * items. {@link normalizeToSum} is this with the item thrown away; where the
 * payload rides along with the number — a score and the option it is for — the
 * throwaway form is not usable and the guard would otherwise be re-written.
 * `fallback` is returned when the masses cannot be normalized, and defaults to
 * the input: an un-normalizable set is already whatever the caller had.
 */
export const renormalize = <T, R = T>(
  items: readonly T[],
  mass: (item: T) => number,
  rescale: (item: T, share: number) => R,
  fallback?: readonly R[]
): readonly R[] => {
  const total = sumBy(items, mass);
  if (total <= 0) return fallback ?? (items as unknown as readonly R[]);
  return items.map((item) => rescale(item, mass(item) / total));
};

/** Arithmetic mean of a projection; 0 for an empty collection (rates, scores, sums). */
export const mean = <T>(
  items: Iterable<T>,
  value: (item: T) => number = (item) => item as unknown as number
): number => meanOf(items, value);

/** Population variance of a projection; 0 for fewer than two samples. */
export const variance = <T>(
  items: readonly T[],
  value: (item: T) => number = (item) => item as unknown as number
): number => {
  if (items.length < 2) return 0;
  const avg = mean(items, value);
  return mean(items, (item) => (value(item) - avg) ** 2);
};

/** Population standard deviation — `sqrt(variance)`. */
export const stdDev: typeof variance = (items, value) => Math.sqrt(variance(items, value));

/**
 * Pearson correlation over the leading `min(xs, ys)` samples. The single
 * correlation implementation behind head training and RL parity scoring.
 */
export const pearson = (xs: readonly number[], ys: readonly number[]): number => {
  const n = Math.min(xs.length, ys.length);
  if (n < 2) return 0;
  const mx = mean(xs.slice(0, n));
  const my = mean(ys.slice(0, n));
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (let i = 0; i < n; i++) {
    const dx = (xs[i] ?? 0) - mx;
    const dy = (ys[i] ?? 0) - my;
    sxy += dx * dy;
    sxx += dx * dx;
    syy += dy * dy;
  }
  return sxx > 0 && syy > 0 ? sxy / Math.sqrt(sxx * syy) : 0;
};