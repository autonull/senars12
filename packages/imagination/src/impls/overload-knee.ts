/** Shared overload-knee detection for degradation curves. */

export interface OverloadPoint {
  multiplier: number;
  quality: number;
}

/** Return the first point where more load costs diminishing quality. */
export function findOverloadKnee<T extends OverloadPoint>(points: readonly T[]): T | null {
  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1]!;
    const curr = points[i]!;
    const qualityDrop = prev.quality - curr.quality;
    const multiplierIncrease = curr.multiplier - prev.multiplier;
    if (multiplierIncrease > 0 && qualityDrop / multiplierIncrease > 0.15 && curr.quality < 0.8) {
      return curr;
    }
  }
  return null;
}
