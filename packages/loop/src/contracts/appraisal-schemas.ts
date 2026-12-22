/**
 * Appraisal Artifact Schemas — Zod schemas for appraisal artifacts.
 */

import { z } from 'zod';
import { nonNegativeInt, positiveInt, unitInterval } from '@senars/config/boundary';
import {
  IterTimestampSchema,
  AppraisalDimensionSchema,
  EvidenceSourceSchema,
  TrendSchema,
  type IterTimestamp,
  type AppraisalDimension,
  type EvidenceSource,
  type Trend,
} from './base-schemas';

/** Appraisal evidence. */
export const AppraisalEvidenceSchema = z.object({
  source: EvidenceSourceSchema,
  description: z.string(),
  value: z.number(),
  weight: unitInterval,
});

/** Dimension appraisal. */
export const DimensionAppraisalSchema = z.object({
  dimension: AppraisalDimensionSchema,
  score: unitInterval,
  confidence: unitInterval,
  evidence: z.array(AppraisalEvidenceSchema),
  trend: TrendSchema,
  metadata: z.record(z.string(), z.unknown()).optional(),
});

/** Appraisal metrics. */
export const AppraisalMetricsSchema = z.object({
  tokensPerIteration: nonNegativeInt,
  timePerIteration: nonNegativeInt,
  oracleCallsPerIteration: nonNegativeInt,
  oracleSuccessRate: unitInterval,
  contractViolationRate: unitInterval,
  beliefGrowthRate: z.number(),
  goalAchievementRate: unitInterval,
  contradictionRate: unitInterval,
  uniqueTasksRatio: unitInterval,
  fallbackUsageRate: unitInterval,
});

/** Full appraisal result. */
export const LoopAppraisalSchema = z.object({
  overallScore: unitInterval,
  dimensions: z.array(DimensionAppraisalSchema),
  timestamp: IterTimestampSchema,
  iteration: nonNegativeInt,
  summary: z.string(),
  recommendations: z.array(z.string()),
  metrics: AppraisalMetricsSchema.optional(),
});

/** Appraisal configuration. */
export const AppraisalConfigSchema = z.object({
  weights: z.record(AppraisalDimensionSchema, unitInterval),
  minEvidence: nonNegativeInt,
  historyWindow: positiveInt,
  detailed: z.boolean(),
});

// Type exports
export type AppraisalEvidence = z.infer<typeof AppraisalEvidenceSchema>;
export type DimensionAppraisal = z.infer<typeof DimensionAppraisalSchema>;
export type AppraisalMetrics = z.infer<typeof AppraisalMetricsSchema>;
export type LoopAppraisal = z.infer<typeof LoopAppraisalSchema>;
export type AppraisalConfig = z.infer<typeof AppraisalConfigSchema>;
