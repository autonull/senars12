/** Appraisal contracts — dimensions, evidence, config, and metrics shapes. */

/** Appraisal dimensions. */
export const APPRAISAL_DIMENSIONS = [
  'efficiency',
  'effectiveness',
  'coherence',
  'adaptability',
  'safety',
  'progress',
] as const;

export type AppraisalDimension = (typeof APPRAISAL_DIMENSIONS)[number];

/** Appraisal result for a dimension. */
export interface DimensionAppraisal {
  /** Dimension name. */
  dimension: AppraisalDimension;
  /** Score [0,1]. */
  score: number;
  /** Confidence in score. */
  confidence: number;
  /** Supporting evidence. */
  evidence: AppraisalEvidence[];
  /** Trend: improving, stable, declining. */
  trend: 'improving' | 'stable' | 'declining';
  /** Metadata. */
  metadata?: Record<string, unknown>;
}

/** Appraisal evidence. */
export interface AppraisalEvidence {
  /** Source of evidence. */
  source: 'metric' | 'contract' | 'oracle' | 'heuristic';
  /** Description. */
  description: string;
  /** Value. */
  value: number;
  /** Weight. */
  weight: number;
}

/** Full appraisal result. */
export interface LoopAppraisal {
  /** Overall score [0,1]. */
  overallScore: number;
  /** Dimension scores. */
  dimensions: DimensionAppraisal[];
  /** Timestamp. */
  timestamp: number;
  /** Iteration. */
  iteration: number;
  /** Summary. */
  summary: string;
  /** Recommendations. */
  recommendations: string[];
}

/** Appraisal configuration. */
export interface AppraisalConfig {
  /** Dimension weights. */
  weights: Record<AppraisalDimension, number>;
  /** Minimum evidence required. */
  minEvidence: number;
  /** History window for trends. */
  historyWindow: number;
  /** Enable detailed appraisal. */
  detailed: boolean;
}

/** Default appraisal configuration. */
export const defaultAppraisalConfig: AppraisalConfig = {
  weights: {
    efficiency: 0.2,
    effectiveness: 0.25,
    coherence: 0.2,
    adaptability: 0.15,
    safety: 0.1,
    progress: 0.1,
  },
  minEvidence: 3,
  historyWindow: 50,
  detailed: true,
};

/** Metrics collected for appraisal. */
export interface AppraisalMetrics {
  /** Tokens per iteration. */
  tokensPerIteration: number;
  /** Wall time per iteration (ms). */
  timePerIteration: number;
  /** Oracle calls per iteration. */
  oracleCallsPerIteration: number;
  /** Success rate of oracle calls. */
  oracleSuccessRate: number;
  /** Contract violation rate. */
  contractViolationRate: number;
  /** Belief growth rate. */
  beliefGrowthRate: number;
  /** Goal achievement rate. */
  goalAchievementRate: number;
  /** Contradiction rate. */
  contradictionRate: number;
  /** Unique tasks processed. */
  uniqueTasksRatio: number;
  /** Fallback usage rate. */
  fallbackUsageRate: number;
}

/** Loop appraiser. */
