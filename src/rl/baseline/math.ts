/**
 * Mathematical utilities for RL baseline computations.
 */

/** Error function approximation (Abramowitz & Stegun 7.1.26). */
export const erf = (x: number): number => {
  const sign = x < 0 ? -1 : 1;
  x = Math.abs(x);
  const a1 = 0.254829592;
  const a2 = -0.284496736;
  const a3 = 1.421413741;
  const a4 = -1.453152027;
  const a5 = 1.061405429;
  const p = 0.3275911;
  const t = 1 / (1 + p * x);
  const y = 1 - ((((a5 * t + a4) * t + a3) * t + a2) * t + a1) * t * Math.exp(-x * x);
  return sign * y;
};

/** Student's t-distribution CDF approximation. */
export const studentTCdf = (t: number, df: number): number => {
  if (df <= 0) return 0;
  // Approximation using the regularized incomplete beta function
  // For large df, t-distribution approaches normal
  if (df > 100) {
    return 0.5 * (1 + erf(t / Math.sqrt(2)));
  }
  // Simple approximation for smaller df
  const x = df / (t * t + df);
  const a = df / 2;
  const b = 0.5;
  // Use symmetry and incomplete beta approximation
  return 1 - 0.5 * x ** a * (1 + (a * (1 - x)) / (b + 1));
};
