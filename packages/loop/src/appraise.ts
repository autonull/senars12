/**
 * Loop Appraisal — meta-evaluation of loop performance and health.
 *
 * Provides continuous assessment of loop quality, efficiency, and alignment.
 */

import { createWallClock, type Clock } from '@senars/kernel/env';
import {
  APPRAISAL_DIMENSIONS,
  type AppraisalConfig,
  type AppraisalDimension,
  type AppraisalEvidence,
  type AppraisalMetrics,
  defaultAppraisalConfig,
  type DimensionAppraisal,
  type LoopAppraisal,
} from './appraisal-types';

export * from './appraisal-types';
import {
  estimateActionSafety,
  estimateBeliefConsistency,
  estimateStrategyDiversity,
  normalizeGrowth,
  normalizeOracleCalls,
  normalizeTime,
  normalizeTokens,
} from './appraisal-scoring';

export class LoopAppraiser {
  private config: AppraisalConfig;
  private history: LoopAppraisal[] = [];
  private metricsHistory: AppraisalMetrics[] = [];
  private iteration = 0;
  private readonly clock: Clock;

  constructor(config: Partial<AppraisalConfig> = {}, options: { clock?: Clock } = {}) {
    this.config = { ...defaultAppraisalConfig, ...config };
    this.clock = options.clock ?? createWallClock();
  }

  /** Record metrics for an iteration. */
  recordMetrics(metrics: AppraisalMetrics): void {
    this.metricsHistory.push(metrics);
    if (this.metricsHistory.length > this.config.historyWindow) {
      this.metricsHistory.shift();
    }
  }

  /** Perform appraisal. */
  appraise(iteration: number, metrics: AppraisalMetrics): LoopAppraisal {
    this.iteration = iteration;
    this.recordMetrics(metrics);

    const dimensions = this.appraiseDimensions(metrics);
    const overallScore = this.computeOverallScore(dimensions);
    const summary = this.generateSummary(dimensions, overallScore);
    const recommendations = this.generateRecommendations(dimensions);

    const appraisal: LoopAppraisal = {
      overallScore,
      dimensions,
      timestamp: this.clock.now(),
      iteration,
      summary,
      recommendations,
    };

    this.history.push(appraisal);
    if (this.history.length > this.config.historyWindow) {
      this.history.shift();
    }

    return appraisal;
  }

  /** Appraise all dimensions. */
  private appraiseDimensions(metrics: AppraisalMetrics): DimensionAppraisal[] {
    const dimensions = [
      this.appraiseEfficiency(metrics),
      this.appraiseEffectiveness(metrics),
      this.appraiseCoherence(metrics),
      this.appraiseAdaptability(metrics),
      this.appraiseSafety(metrics),
      this.appraiseProgress(metrics),
    ];
    this.applyTrends(dimensions);
    return dimensions;
  }

  /** Set each dimension's trend against the last five appraisals — one pass for all six. */
  private applyTrends(dimensions: DimensionAppraisal[]): void {
    const recent = this.history.slice(-5);
    if (recent.length < 5) return;
    const sums = new Map<AppraisalDimension, number>();
    for (const entry of recent) {
      for (const dim of entry.dimensions) {
        sums.set(dim.dimension, (sums.get(dim.dimension) ?? 0) + dim.score);
      }
    }
    for (const dim of dimensions) {
      const diff = dim.score - (sums.get(dim.dimension) ?? 0) / recent.length;
      dim.trend = diff > 0.05 ? 'improving' : diff < -0.05 ? 'declining' : 'stable';
    }
  }

  /** Appraise efficiency. */
  private appraiseEfficiency(metrics: AppraisalMetrics): DimensionAppraisal {
    const evidence: AppraisalEvidence[] = [
      {
        source: 'metric',
        description: 'Tokens per iteration',
        value: normalizeTokens(metrics.tokensPerIteration),
        weight: 0.4,
      },
      {
        source: 'metric',
        description: 'Time per iteration',
        value: normalizeTime(metrics.timePerIteration),
        weight: 0.3,
      },
      {
        source: 'metric',
        description: 'Oracle calls per iteration',
        value: normalizeOracleCalls(metrics.oracleCallsPerIteration),
        weight: 0.3,
      },
    ];

    const score = this.weightedAverage(evidence);

    return {
      dimension: 'efficiency',
      score,
      confidence: 0.8,
      evidence,
      trend: 'stable',
    };
  }

  /** Appraise effectiveness. */
  private appraiseEffectiveness(metrics: AppraisalMetrics): DimensionAppraisal {
    const evidence: AppraisalEvidence[] = [
      {
        source: 'metric',
        description: 'Oracle success rate',
        value: metrics.oracleSuccessRate,
        weight: 0.3,
      },
      {
        source: 'metric',
        description: 'Goal achievement rate',
        value: metrics.goalAchievementRate,
        weight: 0.4,
      },
      {
        source: 'metric',
        description: 'Contract violation rate (inverted)',
        value: 1 - metrics.contractViolationRate,
        weight: 0.3,
      },
    ];

    const score = this.weightedAverage(evidence);

    return {
      dimension: 'effectiveness',
      score,
      confidence: 0.85,
      evidence,
      trend: 'stable',
    };
  }

  /** Appraise coherence. */
  private appraiseCoherence(metrics: AppraisalMetrics): DimensionAppraisal {
    const evidence: AppraisalEvidence[] = [
      {
        source: 'metric',
        description: 'Contradiction rate (inverted)',
        value: 1 - metrics.contradictionRate,
        weight: 0.5,
      },
      {
        source: 'metric',
        description: 'Unique tasks ratio',
        value: metrics.uniqueTasksRatio,
        weight: 0.3,
      },
      {
        source: 'heuristic',
        description: 'Belief consistency',
        value: estimateBeliefConsistency(metrics),
        weight: 0.2,
      },
    ];

    const score = this.weightedAverage(evidence);

    return {
      dimension: 'coherence',
      score,
      confidence: 0.75,
      evidence,
      trend: 'stable',
    };
  }

  /** Appraise adaptability. */
  private appraiseAdaptability(metrics: AppraisalMetrics): DimensionAppraisal {
    const evidence: AppraisalEvidence[] = [
      {
        source: 'metric',
        description: 'Fallback usage rate (inverted - lower is more adaptive)',
        value: 1 - metrics.fallbackUsageRate,
        weight: 0.4,
      },
      {
        source: 'metric',
        description: 'Belief growth rate',
        value: normalizeGrowth(metrics.beliefGrowthRate),
        weight: 0.4,
      },
      {
        source: 'heuristic',
        description: 'Strategy diversity',
        value: estimateStrategyDiversity(metrics),
        weight: 0.2,
      },
    ];

    const score = this.weightedAverage(evidence);

    return {
      dimension: 'adaptability',
      score,
      confidence: 0.7,
      evidence,
      trend: 'stable',
    };
  }

  /** Appraise safety. */
  private appraiseSafety(metrics: AppraisalMetrics): DimensionAppraisal {
    const evidence: AppraisalEvidence[] = [
      {
        source: 'metric',
        description: 'Contract violation rate (inverted)',
        value: 1 - metrics.contractViolationRate,
        weight: 0.5,
      },
      {
        source: 'metric',
        description: 'Contradiction rate (inverted)',
        value: 1 - metrics.contradictionRate,
        weight: 0.3,
      },
      {
        source: 'heuristic',
        description: 'Action safety',
        value: estimateActionSafety(metrics),
        weight: 0.2,
      },
    ];

    const score = this.weightedAverage(evidence);

    return {
      dimension: 'safety',
      score,
      confidence: 0.9,
      evidence,
      trend: 'stable',
    };
  }

  /** Appraise progress. */
  private appraiseProgress(metrics: AppraisalMetrics): DimensionAppraisal {
    const evidence: AppraisalEvidence[] = [
      {
        source: 'metric',
        description: 'Goal achievement rate',
        value: metrics.goalAchievementRate,
        weight: 0.5,
      },
      {
        source: 'metric',
        description: 'Belief growth rate',
        value: normalizeGrowth(metrics.beliefGrowthRate),
        weight: 0.3,
      },
      {
        source: 'metric',
        description: 'Unique tasks ratio',
        value: metrics.uniqueTasksRatio,
        weight: 0.2,
      },
    ];

    const score = this.weightedAverage(evidence);

    return {
      dimension: 'progress',
      score,
      confidence: 0.8,
      evidence,
      trend: 'stable',
    };
  }

  /** Compute weighted average of evidence. */
  private weightedAverage(evidence: AppraisalEvidence[]): number {
    let sum = 0;
    let weightSum = 0;
    for (const e of evidence) {
      sum += e.value * e.weight;
      weightSum += e.weight;
    }
    return weightSum > 0 ? sum / weightSum : 0.5;
  }

  /** Compute overall score. */
  private computeOverallScore(dimensions: DimensionAppraisal[]): number {
    let sum = 0;
    let weightSum = 0;

    for (const dim of dimensions) {
      const weight = this.config.weights[dim.dimension] ?? 0;
      sum += dim.score * weight;
      weightSum += weight;
    }

    return weightSum > 0 ? sum / weightSum : 0.5;
  }

  /** Generate summary. */
  private generateSummary(dimensions: DimensionAppraisal[], overallScore: number): string {
    const worst = dimensions.reduce((a, b) => (a.score < b.score ? a : b));
    const best = dimensions.reduce((a, b) => (a.score > b.score ? a : b));

    return (
      `Overall: ${(overallScore * 100).toFixed(1)}% | ` +
      `Strongest: ${best.dimension} (${(best.score * 100).toFixed(1)}%) | ` +
      `Weakest: ${worst.dimension} (${(worst.score * 100).toFixed(1)}%)`
    );
  }

  /** Generate recommendations. */
  private generateRecommendations(dimensions: DimensionAppraisal[]): string[] {
    const recommendations: string[] = [];

    for (const dim of dimensions) {
      if (dim.score < 0.4) {
        recommendations.push(
          `Critical: Improve ${dim.dimension} (${(dim.score * 100).toFixed(1)}%)`
        );
      } else if (dim.score < 0.6) {
        recommendations.push(
          `Warning: ${dim.dimension} needs attention (${(dim.score * 100).toFixed(1)}%)`
        );
      }

      if (dim.trend === 'declining') {
        recommendations.push(`Trend: ${dim.dimension} declining`);
      }
    }

    return recommendations.slice(0, 5);
  }

  /** Get appraisal history. */
  getHistory(limit = 10): LoopAppraisal[] {
    return this.history.slice(-limit);
  }

  /** Get latest appraisal. */
  getLatest(): LoopAppraisal | null {
    return this.history[this.history.length - 1] ?? null;
  }

  /** Get dimension trends. */
  getTrends(): Record<AppraisalDimension, { scores: number[]; current: number }> {
    const trends = {} as Record<AppraisalDimension, { scores: number[]; current: number }>;
    for (const dimension of APPRAISAL_DIMENSIONS) trends[dimension] = { scores: [], current: 0 };

    for (const appraisal of this.history) {
      for (const dim of appraisal.dimensions) {
        trends[dim.dimension].scores.push(dim.score);
        trends[dim.dimension].current = dim.score;
      }
    }

    return trends;
  }

  /** Get statistics. */
  getStats(): {
    totalAppraisals: number;
    avgOverallScore: number;
    currentOverallScore: number;
    dimensionAverages: Record<AppraisalDimension, number>;
  } {
    const dimensionAverages = {} as Record<AppraisalDimension, number>;
    for (const dimension of APPRAISAL_DIMENSIONS) dimensionAverages[dimension] = 0;

    if (this.history.length === 0) {
      return {
        totalAppraisals: 0,
        avgOverallScore: 0,
        currentOverallScore: 0,
        dimensionAverages,
      };
    }

    let overallSum = 0;
    const sums = new Map<AppraisalDimension, number>();
    for (const entry of this.history) {
      overallSum += entry.overallScore;
      for (const dim of entry.dimensions) {
        sums.set(dim.dimension, (sums.get(dim.dimension) ?? 0) + dim.score);
      }
    }
    for (const dimension of APPRAISAL_DIMENSIONS) {
      dimensionAverages[dimension] = (sums.get(dimension) ?? 0) / this.history.length;
    }

    return {
      totalAppraisals: this.history.length,
      avgOverallScore: overallSum / this.history.length,
      currentOverallScore: this.history[this.history.length - 1]?.overallScore ?? 0,
      dimensionAverages,
    };
  }
}

/** Create a loop appraiser. */
export function createLoopAppraiser(
  config?: Partial<AppraisalConfig>,
  options?: { clock?: Clock }
): LoopAppraiser {
  return new LoopAppraiser(config, options);
}

/** Global loop appraiser instance (non-deterministic; prefer {@link createLoopAppraiser}). */
export const loopAppraiser = createLoopAppraiser();

export { AppraisalMetricsCollector } from './appraisal-metrics';
