/**
 * Beta Calibrator — beta-distribution calibration, more flexible than temperature scaling.
 */

import { createWallClock, type Clock } from '@senars/kernel/env';
import { clamp, sigmoid } from '@senars/util/numeric';
import {
  computeBinStats,
  computeECEFromBins,
  computeMCEFromBins,
} from './calibration-types';
import type { CalibrationConfig, CalibrationPoint, CalibrationResult } from './calibration-types';


/** Beta calibration (more flexible than temperature). */
export class BetaCalibrator {
  private a = 1.0;
  private b = 1.0;
  private data: CalibrationPoint[] = [];

  /** Add calibration data. */
  addData(point: CalibrationPoint): void {
    this.data.push(point);
    if (this.data.length > 10000) {
      this.data = this.data.slice(-5000);
    }
  }

  /** Recalibrate using method of moments. */
  recalibrate(): { a: number; b: number; ece: number } {
    if (this.data.length < 10) {
      return { a: this.a, b: this.b, ece: this.computeECE() };
    }

    // Method of moments for Beta distribution
    const calibrated = this.data.map((d) => this.applyBeta(d.predicted));
    const mean = calibrated.reduce((sum, v) => sum + v, 0) / calibrated.length;
    const variance = calibrated.reduce((sum, v) => sum + (v - mean) ** 2, 0) / calibrated.length;

    if (variance > 0 && mean > 0 && mean < 1) {
      const phi = (mean * (1 - mean)) / variance - 1;
      this.a = mean * phi;
      this.b = (1 - mean) * phi;
      // Clamp to reasonable bounds
      this.a = clamp(this.a, 0.1, 100);
      this.b = clamp(this.b, 0.1, 100);
    }

    return { a: this.a, b: this.b, ece: this.computeECE() };
  }

  /** Apply beta calibration. */
  applyBeta(confidence: number): number {
    // Beta calibration: map p to Beta CDF
    // Simplified: use regularized incomplete beta function approximation
    const p = clamp(confidence, 1e-7, 1 - 1e-7);
    // This is a simplified version - full implementation would use special functions
    return p ** this.a / (p ** this.a + (1 - p) ** this.b);
  }

  /** Calibrate a confidence value. */
  calibrate(confidence: number): CalibrationResult {
    const calibrated = this.applyBeta(confidence);
    const bins = computeBinStats(this.data, (p) => this.applyBeta(p));
    const ece = computeECEFromBins(bins, this.data.length);
    const mce = computeMCEFromBins(bins);

    return {
      calibrated,
      method: 'beta',
      params: { a: this.a, b: this.b },
      ece,
      mce,
    };
  }

  /** Compute ECE. */
  computeECE(): number {
    const bins = computeBinStats(this.data, (p) => this.applyBeta(p));
    return computeECEFromBins(bins, this.data.length);
  }

  /** Compute MCE. */
  computeMCE(): number {
    const bins = computeBinStats(this.data, (p) => this.applyBeta(p));
    return computeMCEFromBins(bins);
  }
}
