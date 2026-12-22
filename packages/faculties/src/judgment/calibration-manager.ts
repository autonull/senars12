/**
 * Calibration Manager — manages multiple calibrators and demotion.
 */

import { createWallClock, type Clock } from '@senars/kernel/env';
import { IsotonicCalibrator } from './isotonic-calibrator';
import type { TelemetryCollector } from './telemetry';
import { BetaCalibrator } from './beta-calibrator';
import { TemperatureScaler } from './temperature-scaler';
import {
  computeECEFromBins,
  defaultCalibrationConfig,
  type CalibrationConfig,
  type CalibrationMethod,
  type CalibrationPoint,
  type CalibrationResult,
} from './calibration-types';
import type { JudgmentCalibration } from './types';


/** Calibration manager — manages multiple calibrators and demotion. */
export class CalibrationManager {
  private config: CalibrationConfig;
  private temperatureScaler = new TemperatureScaler();
  private betaCalibrator = new BetaCalibrator();
  private isotonicCalibrator = new IsotonicCalibrator();
  private lastRecalibrated = 0;
  private demoted = false;
  private demotionFactor = 1.0;
  private readonly clock: Clock;
  private readonly telemetry?: TelemetryCollector;

  constructor(
    config: Partial<CalibrationConfig> = {},
    options: { clock?: Clock; telemetry?: TelemetryCollector } = {}
  ) {
    this.config = { ...defaultCalibrationConfig, ...config };
    this.clock = options.clock ?? createWallClock();
    this.telemetry = options.telemetry;
  }

  /** Record a judgment outcome. */
  async recordOutcome(
    predicted: number,
    actual: number,
    metadata?: Record<string, unknown>
  ): Promise<void> {
    const point: CalibrationPoint = {
      predicted,
      actual,
      timestamp: this.clock.now(),
      metadata,
    };

    this.temperatureScaler.addData(point);
    this.betaCalibrator.addData(point);
    this.isotonicCalibrator.record(predicted, actual === 1);

    // Check for recalibration
    const now = this.clock.now();
    if (now - this.lastRecalibrated > this.config.recalibrateIntervalMs) {
      const recalResult = await this.recalibrate();
      // Emit calibration update telemetry
      if (this.telemetry) {
        await this.telemetry.calibrationUpdate(
          this.config.method,
          {
            temperature: recalResult.temperature,
            betaA: recalResult.beta.a,
            betaB: recalResult.beta.b,
          },
          this.temperatureScaler.computeECE(),
          this.temperatureScaler.computeMCE(),
          this.temperatureScaler.getDataCount()
        );
      }
    }

    // Check for demotion
    if (this.config.enableDemotion && !this.demoted) {
      const ece = this.temperatureScaler.computeECE();
      if (ece > this.config.demotionThreshold) {
        this.demoted = true;
        this.demotionFactor = this.config.demotionFactor;
        // Emit demotion telemetry instead of console.warn
        if (this.telemetry) {
          await this.telemetry.demotion(
            ece,
            this.config.demotionThreshold,
            this.config.demotionFactor
          );
        }
      }
    }
  }

  /** Recalibrate all calibrators. */
  async recalibrate(): Promise<{
    temperature: number;
    beta: { a: number; b: number };
    isotonic: number;
  }> {
    const tempResult = this.temperatureScaler.recalibrate();
    const betaResult = this.betaCalibrator.recalibrate();
    this.isotonicCalibrator.recompute();
    this.lastRecalibrated = this.clock.now();

    const result = {
      temperature: tempResult.temperature,
      beta: { a: betaResult.a, b: betaResult.b },
      isotonic: 0, // No single param
    };

    // Emit calibration update telemetry
    if (this.telemetry) {
      await this.telemetry.calibrationUpdate(
        this.config.method,
        { temperature: result.temperature, betaA: result.beta.a, betaB: result.beta.b },
        this.temperatureScaler.computeECE(),
        this.temperatureScaler.computeMCE(),
        this.temperatureScaler.getDataCount()
      );
    }

    return result;
  }

  /** Calibrate a confidence value. */
  calibrate(confidence: number): JudgmentCalibration {
    let result: CalibrationResult;

    switch (this.config.method) {
      case 'temperature':
        result = this.temperatureScaler.calibrate(confidence);
        break;
      case 'beta':
        result = this.betaCalibrator.calibrate(confidence);
        break;
      case 'isotonic':
        result = {
          calibrated: this.isotonicCalibrator.calibrate(confidence),
          method: 'isotonic',
          params: {},
          ece: 0,
          mce: 0,
        };
        break;
      case 'none':
      default:
        return {
          applied: false,
          factor: this.demoted ? this.demotionFactor : 1.0,
          preConfidence: confidence,
          postConfidence: confidence * (this.demoted ? this.demotionFactor : 1.0),
          method: 'none',
          judgeECE: {},
        };
    }

    // Apply demotion factor if demoted
    const finalCalibrated = this.demoted
      ? result.calibrated * this.demotionFactor
      : result.calibrated;

    return {
      applied: true,
      factor: finalCalibrated / Math.max(0.001, confidence),
      preConfidence: confidence,
      postConfidence: finalCalibrated,
      method: this.config.method,
      judgeECE: {},
    };
  }

  /** Check if demoted. */
  isDemoted(): boolean {
    return this.demoted;
  }

  /** Get demotion factor. */
  getDemotionFactor(): number {
    return this.demotionFactor;
  }

  /** Reset demotion (e.g., after model update). */
  resetDemotion(): void {
    this.demoted = false;
    this.demotionFactor = 1.0;
  }

  /** Get calibration statistics. */
  getStats(): {
    method: CalibrationMethod;
    demoted: boolean;
    demotionFactor: number;
    temperature: number;
    betaParams: { a: number; b: number };
    dataPoints: number;
    ece: number;
    mce: number;
  } {
    return {
      method: this.config.method,
      demoted: this.demoted,
      demotionFactor: this.demotionFactor,
      temperature: this.temperatureScaler.getTemperature(),
      betaParams: { a: this.betaCalibrator['a'], b: this.betaCalibrator['b'] },
      dataPoints: this.temperatureScaler.getDataCount(),
      ece: this.temperatureScaler.computeECE(),
      mce: this.temperatureScaler.computeMCE(),
    };
  }
}

/** Create a calibration manager. */
export function createCalibrationManager(
  config?: Partial<CalibrationConfig>,
  options?: { clock?: Clock; telemetry?: TelemetryCollector }
): CalibrationManager {
  return new CalibrationManager(config, options);
}

/** Global calibration manager (non-deterministic; prefer {@link createCalibrationManager}). */
export const calibrationManager = createCalibrationManager();
