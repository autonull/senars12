/** Clamp a value to a range. */
export const clamp = (v: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, v));

/** Clamp to [0, 1]. */
export const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

/**
 * Clamp to `[-bound, bound]` — the bound a reward, a score or a policy signal
 * carries. Signed, unlike {@link clamp01}: a negative reward is information, and
 * a clamp that floored it at zero would report every loss as neutrality.
 */
export const clampSigned = (v: number, bound = 1): number => clamp(v, -bound, bound);