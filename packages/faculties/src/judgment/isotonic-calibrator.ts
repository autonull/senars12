/**
 * Isotonic Calibrator — judgment calibration using isotonic regression.
 */

/** Judge calibration using isotonic regression. */
export class IsotonicCalibrator {
  private bins: Map<number, { correct: number; total: number }> = new Map();
  private calibratedMap: Map<number, number> = new Map();

  /** Record a prediction outcome. */
  record(predicted: number, correct: boolean): void {
    const bin = Math.round(predicted * 100) / 100; // 2 decimal places
    const entry = this.bins.get(bin) ?? { correct: 0, total: 0 };
    entry.total++;
    if (correct) entry.correct++;
    this.bins.set(bin, entry);
  }

  /** Calibrate a prediction. */
  calibrate(predicted: number): number {
    if (this.calibratedMap.size === 0) {
      this.recompute();
    }
    return this.calibratedMap.get(predicted) ?? predicted;
  }

  /** Recompute calibration map using isotonic regression (PAVA). */
  recompute(): void {
    // Sort bins by predicted probability
    const sortedBins = Array.from(this.bins.entries())
      .sort(([a], [b]) => a - b)
      .map(([pred, { correct, total }]) => ({
        pred,
        observed: total > 0 ? correct / total : pred,
        weight: total,
      }));

    // Pool Adjacent Violators Algorithm (PAVA)
    const blocks: Array<{ pred: number; observed: number; weight: number }> = [];

    for (const bin of sortedBins) {
      blocks.push({ ...bin });
      // Merge if monotonicity violated
      while (blocks.length >= 2) {
        const last = blocks[blocks.length - 1]!;
        const prev = blocks[blocks.length - 2]!;
        if (last.observed < prev.observed) {
          // Pool
          const totalWeight = last.weight + prev.weight;
          const pooledObserved =
            (last.observed * last.weight + prev.observed * prev.weight) / totalWeight;
          blocks[blocks.length - 2] = {
            pred: prev.pred,
            observed: pooledObserved,
            weight: totalWeight,
          };
          blocks.pop();
        } else {
          break;
        }
      }
    }

    // Build calibrated map
    this.calibratedMap.clear();
    for (const block of blocks) {
      this.calibratedMap.set(block.pred, block.observed);
    }
  }

  /** Get calibration data. */
  getData() {
    return Array.from(this.bins.entries()).map(([pred, { correct, total }]) => ({
      predicted: pred,
      observed: total > 0 ? correct / total : 0,
      count: total,
    }));
  }
}
