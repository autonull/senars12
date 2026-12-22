/**
 * Base Schemas — shared Zod schemas for iteration artifacts.
 */

import { z } from 'zod';
import {
  intBetween,
  nonEmpty,
  nonNegativeInt,
  positiveInt,
  unitInterval,
  uuid,
} from '@senars/config/boundary';
import type { Term } from '@senars/terms/kernel-terms';
import type { Truth, TruthValue } from '@senars/kernel/truth';
import type { Task, TimestampMs } from '@senars/kernel/types';

/** Unique identifier (UUID). */
export const IterIdSchema = uuid;

/** Timestamp (milliseconds since epoch). */
export const IterTimestampSchema = nonNegativeInt;

/** Term reference (serialized). */
export const IterTermRefSchema = z.object({
  /** Term string representation. */
  term: z.string(),
  /** Term hash for quick comparison. */
  hash: z.string(),
});

/** Truth value reference (matches generated schema format). */
export const IterTruthRefSchema = z.object({
  /** Frequency component [0,1]. */
  frequency: unitInterval,
  /** Confidence component [0,1]. */
  confidence: unitInterval,
});

/** Task reference (serialized). */
export const IterTaskRefSchema = z.object({
  /** Term string representation. */
  term: z.string(),
  /** Truth value. */
  truth: IterTruthRefSchema,
  /** Task type. */
  type: z.enum(['belief', 'goal', 'question']),
  /** Priority weight. */
  priority: z.number(),
  /** Optional stamp. */
  stamp: z
    .object({
      id: z.string(),
      ts: z.number(),
      parents: z.array(z.string()),
      derivation: z.array(z.string()),
      evidence: z.number(),
    })
    .optional(),
});

/** Selection strategy. */
export const SelectionStrategySchema = z.enum([
  'utility',
  'voi',
  'epsilon_greedy',
  'thompson',
  'ucb',
  'softmax',
  'priority',
]);

/** Contract type. */
export const IterContractTypeSchema = z.enum([
  'safety',
  'liveness',
  'resource',
  'progress',
  'consistency',
  'validity',
]);

/** Contract severity. */
export const IterContractSeveritySchema = z.enum(['warning', 'error', 'critical']);

/** Anomaly type. */
export const AnomalyTypeSchema = z.enum([
  'stall',
  'divergence',
  'contradiction',
  'resource_exhaustion',
  'oracle_failure',
  'gate_failure',
  'contract_violation',
]);

/** Anomaly severity. */
export const AnomalySeveritySchema = z.enum(['low', 'medium', 'high', 'critical']);

/** Repair action type. */
export const RepairActionTypeSchema = z.enum([
  'clear_cache',
  'restart_oracle',
  'replan',
  'rollback_state',
  'recalibrate',
  'reduce_budget',
  'fallback_faculty',
  'alert_human',
]);

/** Appraisal dimension. */
export const AppraisalDimensionSchema = z.enum([
  'efficiency',
  'effectiveness',
  'coherence',
  'adaptability',
  'safety',
  'progress',
]);

/** Evidence source. */
export const EvidenceSourceSchema = z.enum(['metric', 'contract', 'oracle', 'heuristic']);

/** Trend. */
export const TrendSchema = z.enum(['improving', 'stable', 'declining']);

// Type exports
export type IterId = z.infer<typeof IterIdSchema>;
export type IterTimestamp = z.infer<typeof IterTimestampSchema>;
export type IterTermRef = z.infer<typeof IterTermRefSchema>;
export type IterTruthRef = z.infer<typeof IterTruthRefSchema>;
export type IterTaskRef = z.infer<typeof IterTaskRefSchema>;
export type SelectionStrategy = z.infer<typeof SelectionStrategySchema>;
export type IterContractType = z.infer<typeof IterContractTypeSchema>;
export type IterContractSeverity = z.infer<typeof IterContractSeveritySchema>;
export type AnomalyType = z.infer<typeof AnomalyTypeSchema>;
export type AnomalySeverity = z.infer<typeof AnomalySeveritySchema>;
export type RepairActionType = z.infer<typeof RepairActionTypeSchema>;
export type AppraisalDimension = z.infer<typeof AppraisalDimensionSchema>;
export type EvidenceSource = z.infer<typeof EvidenceSourceSchema>;
export type Trend = z.infer<typeof TrendSchema>;
