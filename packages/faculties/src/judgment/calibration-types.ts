/**
 * Calibration Types — shared calibration config, points and results.
 */

import type { JudgmentCalibration } from './types';

/** Calibration method. */
export type CalibrationMethod = 'temperature' | 'isotonic' | 'platt' | 'beta' | 'none';

/** Calibration configuration. */
export interface CalibrationConfig {
  /** Method to use. */
  method: CalibrationMethod;
  /** Minimum samples before calibrating. */
  minSamples: number;
  /** Recalibration interval (ms). */
  recalibrateIntervalMs: number;
  /** Temperature bounds. */
  temperatureBounds: [number, number];
  /** Enable demotion. */
  enableDemotion: boolean;
  /** Demotion threshold (ECE). */
  demotionThreshold: number;
  /** Demotion factor. */
  demotionFactor: number;
}

/** Default calibration configuration. */
export const defaultCalibrationConfig: CalibrationConfig = {
  method: 'temperature',
  minSamples: 50,
  recalibrateIntervalMs: 60000, // 1 minute
  temperatureBounds: [0.1, 10.0],
  enableDemotion: true,
  demotionThreshold: 0.1, // ECE > 0.1 triggers demotion
  demotionFactor: 0.5,
};

/** Calibration data point. */
export interface CalibrationPoint {
  /** Predicted confidence. */
  predicted: number;
  /** Actual outcome (1 = correct, 0 = incorrect). */
  actual: number;
  /** Timestamp. */
  timestamp: number;
  /** Context metadata. */
  metadata?: Record<string, unknown>;
}

/** Calibration result. */
export interface CalibrationResult {
  /** Calibrated confidence. */
  calibrated: number;
  /** Method used. */
  method: CalibrationMethod;
  /** Calibration parameters. */
  params: Record<string, number>;
  /** Expected Calibration Error. */
  ece: number;
  /** Maximum Calibration Error. */
  mce: number;
}

/** Shared binning logic for calibration error computation. */
const BINS = 10;

export interface BinStats {
  correct: number;
  total: number;
}

/** Compute bin statistics for a set of calibration points using a calibration function. */
export function computeBinStats(
  data: CalibrationPoint[],
  calibrateFn: (predicted: number) => number
): BinStats[] {
  const bins: BinStats[] = Array.from({ length: BINS }, () => ({ correct: 0, total: 0 }));

  for (const point of data) {
    const calibrated = calibrateFn(point.predicted);
    const binIndex = Math.min(Math.floor(calibrated * BINS), BINS - 1);
    const bin = bins[binIndex]!;
    bin.total++;
    bin.correct += point.actual;
  }

  return bins;
}

/** Compute ECE from bin statistics. */
export function computeECEFromBins(bins: BinStats[], dataLength: number): number {
  if (dataLength === 0) return 0;

  let ece = 0;
  let total = 0;

  for (let b = 0; b < BINS; b++) {
    const bin = bins[b]!;
    const { correct, total: binTotal } = bin;
    if (binTotal > 0) {
      const accuracy = correct / binTotal;
      const confidence = (b + 0.5) / BINS;
      ece += (binTotal / dataLength) * Math.abs(accuracy - confidence);
      total += binTotal;
    }
  }

  return total > 0 ? ece : 1.0;
}

/** Compute MCE from bin statistics. */
export function computeMCEFromBins(bins: BinStats[]): number {
  let mce = 0;

  for (let b = 0; b < BINS; b++) {
    const bin = bins[b]!;
    const { correct, total: binTotal } = bin;
    if (binTotal > 0) {
      const accuracy = correct / binTotal;
      const confidence = (b + 0.5) / BINS;
      mce = Math.max(mce, Math.abs(accuracy - confidence));
    }
  }

  return mce;
}

/** Temperature scaler. */
