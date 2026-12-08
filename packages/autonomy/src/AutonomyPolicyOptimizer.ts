import { createLogger } from '@senars/util/logger';
import { clamp01 } from '@senars/util/numeric';
import type { RLFPLearner, TaskOutcome, TaskRewardMetrics } from '@senars/rlfp/RLFPLearner';
import type { AutonomyConfigInput } from './config';
import type { AutonomyNAR } from './ports';

const logger = createLogger({ scope: 'AutonomyPolicyOptimizer' });

export interface AutonomyPolicyOptimizerOptions {
  rlfp: RLFPLearner;
  nar: AutonomyNAR;
  config: AutonomyConfigInput;
  /** How often to run optimization (in autonomy ticks). */
  optimizeInterval?: number;
  /** Minimum cycles before optimization starts. */
  warmupCycles?: number;
}

/**
 * AutonomyPolicyOptimizer — uses RLFP to optimize autonomy parameters.
 * Observes autonomy outcomes and tunes: hz, maxCyclesPerWindow, curiosity/consolidation settings.
 */
export class AutonomyPolicyOptimizer {
  private readonly rlfp: RLFPLearner;
  private readonly nar: AutonomyNAR;
  private readonly config: AutonomyConfigInput;
  private readonly optimizeInterval: number;
  private readonly warmupCycles: number;

  private tickCount = 0;
  private lastOptimizationTick = 0;
  private lastMetrics: TaskRewardMetrics | null = null;

  constructor(options: AutonomyPolicyOptimizerOptions) {
    this.rlfp = options.rlfp;
    this.nar = options.nar;
    this.config = options.config;
    this.optimizeInterval = options.optimizeInterval ?? 100;
    this.warmupCycles = options.warmupCycles ?? 50;
  }

  /**
   * Call on each autonomy tick to record outcomes and potentially optimize.
   */
  async onTick(outcome: AutonomyTickOutcome): Promise<void> {
    this.tickCount++;

    // Record outcome for RLFP
    if (outcome.reward !== undefined) {
      const taskOutcome: TaskOutcome = {
        taskType: 'meta_reasoning',
        success: outcome.reward > 0,
        metrics: {
          passRate: outcome.reward > 0 ? 1 : 0,
          avgTestDuration: outcome.metrics?.durationMs ?? 1,
          coverageDelta: outcome.metrics?.coverageDelta ?? 0,
          memoryOverage: outcome.metrics?.memoryOverage ?? 0,
          cpuThrottleTime: outcome.metrics?.cpuThrottleTime ?? 0,
          derivationDepthReduction: outcome.metrics?.derivationDepthReduction ?? 0,
          selfModelAccuracy: outcome.metrics?.selfModelAccuracy ?? 0,
          contradictionReduction: outcome.metrics?.contradictionReduction ?? 0,
          typecheckPassed: 1,
          lintPassed: 1,
          durationMs: outcome.metrics?.durationMs ?? 1,
        },
      };

      const reward = this.rlfp.calculateRewardFromTask(taskOutcome);
      this.rlfp.reward(reward, `autonomy-tick-${this.tickCount}`);
      const m = taskOutcome.metrics;
      this.lastMetrics = {
        passRate: m.passRate ?? (taskOutcome.success ? 1 : 0),
        avgTestDuration: m.avgTestDuration ?? 1,
        coverageDelta: m.coverageDelta ?? 0,
        memoryOverage: m.memoryOverage ?? 0,
        cpuThrottleTime: m.cpuThrottleTime ?? 0,
      };
    }

    // Run optimization periodically
    if (this.shouldOptimize()) {
      await this.optimize();
    }
  }

  private shouldOptimize(): boolean {
    if (this.nar.getCycleCount() < this.warmupCycles) return false;
    if (this.tickCount - this.lastOptimizationTick < this.optimizeInterval) return false;
    return true;
  }

  private async optimize(): Promise<void> {
    logger.info('Running autonomy policy optimization', {
      cycle: this.nar.getCycleCount(),
      tick: this.tickCount,
    });

    try {
      // Get current tunable knobs
      const knobs = this.rlfp.getTunableKnobs();

      // Filter for autonomy-specific parameters
      const autonomyKnobs = Object.entries(knobs).filter(
        ([key]) =>
          key.startsWith('autonomy.') ||
          key.startsWith('curiosity.') ||
          key.startsWith('consolidation.')
      );

      // Run RLFP optimization
      this.rlfp.optimize();

      // Apply any autonomy parameter updates from the optimization
      for (const [key, knob] of autonomyKnobs) {
        const newValue = knob.current;
        await this.applyAutonomyParameter(key, newValue);
      }

      this.lastOptimizationTick = this.tickCount;

      logger.info('Autonomy policy optimization complete', {
        appliedCount: autonomyKnobs.length,
      });
    } catch (error) {
      logger.warn('Autonomy policy optimization failed', { error });
    }
  }

  private async applyAutonomyParameter(param: string, value: number): Promise<void> {
    // Update the NAR config
    const narConfig = this.nar.getConfig();
    if (!narConfig.autonomy) return;

    const roundedValue = Math.round(value);

    switch (param) {
      case 'autonomy.hz':
        narConfig.autonomy.hz = Math.max(1, roundedValue);
        break;
      case 'autonomy.maxCyclesPerWindow':
        narConfig.autonomy.maxCyclesPerWindow = Math.max(10, roundedValue);
        break;
      case 'autonomy.maxWallClockMsPerWindow':
        narConfig.autonomy.maxWallClockMsPerWindow = Math.max(1000, roundedValue);
        break;
      case 'autonomy.backpressureThreshold':
        narConfig.autonomy.backpressureThreshold = clamp01(value);
        break;
      case 'autonomy.curiosity.maxQuestionsPerWindow':
        if (!narConfig.autonomy.curiosity) narConfig.autonomy.curiosity = {};
        narConfig.autonomy.curiosity.maxQuestionsPerWindow = Math.max(1, roundedValue);
        break;
      case 'autonomy.curiosity.maxConfidence':
        if (!narConfig.autonomy.curiosity) narConfig.autonomy.curiosity = {};
        narConfig.autonomy.curiosity.maxConfidence = clamp01(value);
        break;
      case 'autonomy.consolidation.intervalCycles':
        if (!narConfig.autonomy.consolidation) narConfig.autonomy.consolidation = {};
        narConfig.autonomy.consolidation.intervalCycles = Math.max(10, roundedValue);
        break;
    }

    // Record the parameter change in the RLFP ledger
    this.rlfp.applyTuningUpdate(param, value);

    logger.debug('Applied autonomy parameter', { param, value });
  }

  getStats(): {
    tickCount: number;
    lastOptimizationTick: number;
    lastMetrics: TaskRewardMetrics | null;
  } {
    return {
      tickCount: this.tickCount,
      lastOptimizationTick: this.lastOptimizationTick,
      lastMetrics: this.lastMetrics,
    };
  }
}

export interface AutonomyTickOutcome {
  action?: string;
  reward: number;
  metrics?: Record<string, number>;
}
