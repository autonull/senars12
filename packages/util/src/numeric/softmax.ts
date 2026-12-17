import { safeRatio } from './ratios';

/** The max is a loop, not `Math.max(...values)`: the spread is a call-arity limit. */
export const softmax = (values: readonly number[]): number[] => {
  const n = values.length;
  if (n === 0) return [];
  let max = Number.NEGATIVE_INFINITY;
  for (let i = 0; i < n; i++) {
    const v = values[i]!;
    if (v > max) max = v;
  }
  const exps = new Array<number>(n);
  let total = 0;
  for (let i = 0; i < n; i++) {
    const e = Math.exp(values[i]! - max);
    exps[i] = e;
    total += e;
  }
  for (let i = 0; i < n; i++) {
    exps[i] = safeRatio(exps[i]!, total);
  }
  return exps;
};

/**
 * Convert items with scores to weighted items using softmax.
 * Useful for temperature-controlled sampling strategies.
 */
export const softmaxWeights = <T>(
  items: readonly T[],
  scoreOf: (item: T) => number
): Array<{ item: T; weight: number }> => {
  const n = items.length;
  if (n === 0) return [];
  // First pass: compute scores and find max
  let max = Number.NEGATIVE_INFINITY;
  const scores = new Array<number>(n);
  for (let i = 0; i < n; i++) {
    const s = scoreOf(items[i]!);
    scores[i] = s;
    if (s > max) max = s;
  }
  // Second pass: compute exps and total
  const exps = new Array<number>(n);
  let total = 0;
  for (let i = 0; i < n; i++) {
    const e = Math.exp(scores[i]! - max);
    exps[i] = e;
    total += e;
  }
  // Third pass: build result with normalized weights
  const result: Array<{ item: T; weight: number }> = new Array(n);
  for (let i = 0; i < n; i++) {
    result[i] = { item: items[i]!, weight: safeRatio(exps[i]!, total) };
  }
  return result;
};

/**
 * Inverse temperature: `1 / T`, floored so a zero temperature degrades to greedy
 * rather than dividing by zero.
 */
export const invTemperature = (temperature: number): number => 1 / Math.max(temperature, 1e-9);