/**
 * Temperature Scaler — logit-space temperature scaling for confidence.
 */

import { clamp, sigmoid } from '@senars/util/numeric';
import {
  computeBinStats,
  computeECEFromBins,
  computeMCEFromBins,
} from './calibration-types';
import type { CalibrationConfig, CalibrationPoint, CalibrationResult } from './calibration-types';

export class TemperatureScaler {
  private temperature = 1.0;
  private data: CalibrationPoint[] = [];
  private lastRecalibrated = 0;

  constructor(private bounds: [number, number] = [0.1, 10.0]) {}

  /** Add calibration data. */
  addData(point: CalibrationPoint): void {
    this.data.push(point);
    // Keep only recent data
    if (this.data.length > 10000) {
      this.data = this.data.slice(-5000);
    }
  }

  /** Recalibrate temperature. */
  recalibrate(): { temperature: number; ece: number } {
    if (this.data.length < 10) {
      return { temperature: this.temperature, ece: this.computeECE() };
    }

    // Binary search for optimal temperature
    let low = this.bounds[0];
    let high = this.bounds[1];
    let bestTemp = this.temperature;
    let bestECE = this.computeECEForTemp(this.temperature);

    for (let i = 0; i < 20; i++) {
      const mid = (low + high) / 2;
      const eceMid = this.computeECEForTemp(mid);
      const eceLow = this.computeECEForTemp(low);
      const eceHigh = this.computeECEForTemp(high);

      if (eceMid < bestECE) {
        bestECE = eceMid;
        bestTemp = mid;
      }

      if (eceLow < eceHigh) {
        high = mid;
      } else {
        low = mid;
      }
    }

    this.temperature = bestTemp;
    this.lastRecalibrated = Date.now();
    return { temperature: this.temperature, ece: bestECE };
  }

  /** Compute ECE for a given temperature. */
  private computeECEForTemp(temp: number): number {
    const bins = computeBinStats(this.data, (p) => this.applyTemperature(p, temp));
    return computeECEFromBins(bins, this.data.length);
  }

  /** Apply temperature scaling. */
  applyTemperature(confidence: number, temp?: number): number {
    const t = temp ?? this.temperature;
    if (t === 1.0) return confidence;
    // Temperature scaling: softmax(logits / T) -> for binary, sigmoid(logit / T)
    // logit = log(p / (1-p))
    const eps = 1e-7;
    const p = clamp(confidence, eps, 1 - eps);
    const logit = Math.log(p / (1 - p));
    const scaledLogit = logit / t;
    return sigmoid(scaledLogit);
  }

  /** Calibrate a confidence value. */
  calibrate(confidence: number): CalibrationResult {
    const calibrated = this.applyTemperature(confidence);
    const bins = computeBinStats(this.data, (p) => this.applyTemperature(p));
    const ece = computeECEFromBins(bins, this.data.length);
    const mce = computeMCEFromBins(bins);

    return {
      calibrated,
      method: 'temperature',
      params: { temperature: this.temperature },
      ece,
      mce,
    };
  }

  /** Compute ECE with current temperature. */
  computeECE(): number {
    const bins = computeBinStats(this.data, (p) => this.applyTemperature(p));
    return computeECEFromBins(bins, this.data.length);
  }

  /** Compute MCE (Maximum Calibration Error). */
  computeMCE(): number {
    const bins = computeBinStats(this.data, (p) => this.applyTemperature(p));
    return computeMCEFromBins(bins);
  }

  /** Get current temperature. */
  getTemperature(): number {
    return this.temperature;
  }

  /** Get data count. */
  getDataCount(): number {
    return this.data.length;
  }
}
