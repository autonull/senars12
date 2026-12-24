/** Pure appraisal scoring transforms and heuristics. */

import type { AppraisalMetrics } from './appraisal-types';

/** Normalize tokens per iteration (lower is better). */
export const normalizeTokens = (tokens: number): number => {
  // Assume 1000 tokens is baseline, 10000 is poor
  return Math.max(0, 1 - (tokens - 1000) / 9000);
};

/** Normalize time per iteration (lower is better). */
export const normalizeTime = (ms: number): number => {
  // Assume 100ms baseline, 5000ms poor
  return Math.max(0, 1 - (ms - 100) / 4900);
};

/** Normalize oracle calls (lower is better). */
export const normalizeOracleCalls = (calls: number): number => {
  // Assume 1 call baseline, 20 calls poor
  return Math.max(0, 1 - (calls - 1) / 19);
};

/** Normalize growth rate. */
export const normalizeGrowth = (rate: number): number => {
  // Rate of 0.1 per iteration is good
  return Math.min(1, rate * 10);
};

/** Estimate belief consistency. */
export const estimateBeliefConsistency = (metrics: AppraisalMetrics): number => {
  // Heuristic: low contradiction rate = high consistency
  return 1 - metrics.contradictionRate;
};

/** Estimate strategy diversity. */
export const estimateStrategyDiversity = (metrics: AppraisalMetrics): number => {
  // Heuristic: unique tasks ratio indicates diversity
  return metrics.uniqueTasksRatio;
};

/** Estimate action safety. */
export const estimateActionSafety = (metrics: AppraisalMetrics): number => {
  // Heuristic: low contract violations + low contradictions = safe
  return (1 - metrics.contractViolationRate + 1 - metrics.contradictionRate) / 2;
};

