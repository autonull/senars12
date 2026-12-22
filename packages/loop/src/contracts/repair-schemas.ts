/**
 * Repair Artifact Schemas — Zod schemas for repair artifacts.
 */

import { z } from 'zod';
import { nonNegativeInt, unitInterval } from '@senars/config/boundary';
import {
  IterIdSchema,
  IterTimestampSchema,
  IterTaskRefSchema,
  AnomalyTypeSchema,
  AnomalySeveritySchema,
  RepairActionTypeSchema,
  type IterId,
  type IterTimestamp,
  type IterTaskRef,
  type AnomalyType,
  type AnomalySeverity,
  type RepairActionType,
} from './base-schemas';

/** Resource usage. */
export const ResourceUsageSchema = z.object({
  cpu: unitInterval,
  memory: nonNegativeInt,
  tokensUsed: nonNegativeInt,
  tokensRemaining: nonNegativeInt,
  wallTimeMs: nonNegativeInt,
});

/** Oracle health. */
export const OracleHealthSchema = z.object({
  operation: z.string(),
  available: z.boolean(),
  errorRate: unitInterval,
  avgLatencyMs: nonNegativeInt,
});

/** Gate state. */
export const GateStateSchema = z.object({
  name: z.string(),
  consecutiveFailures: nonNegativeInt,
  lastError: z.string().optional(),
});

/** Repair action. */
export const RepairActionSchema = z.object({
  type: RepairActionTypeSchema,
  target: z.string(),
  params: z.record(z.string(), z.unknown()),
  priority: z.number(),
  estimatedRecoveryMs: nonNegativeInt,
  safe: z.boolean(),
});

/** Anomaly. */
export const AnomalySchema = z.object({
  type: AnomalyTypeSchema,
  severity: AnomalySeveritySchema,
  description: z.string(),
  detectedAt: IterTimestampSchema,
  context: z.object({
    iteration: nonNegativeInt,
    recentTasks: z.array(IterTaskRefSchema),
    beliefs: z.array(IterTaskRefSchema),
    goals: z.array(IterTaskRefSchema),
    resources: ResourceUsageSchema,
    oracleHealth: z.array(OracleHealthSchema),
    gateStates: z.array(GateStateSchema),
  }),
  suggestedRepairs: z.array(RepairActionSchema),
  id: IterIdSchema,
});

/** Repair context. */
export const RepairContextSchema = z.object({
  iteration: nonNegativeInt,
  recentTasks: z.array(IterTaskRefSchema),
  beliefs: z.array(IterTaskRefSchema),
  goals: z.array(IterTaskRefSchema),
  resources: ResourceUsageSchema,
  oracleHealth: z.array(OracleHealthSchema),
  gateStates: z.array(GateStateSchema),
  clock: z.unknown(),
});

/** Repair result. */
export const RepairResultSchema = z.object({
  anomalyId: IterIdSchema,
  actions: z.array(RepairActionSchema),
  success: z.boolean(),
  durationMs: nonNegativeInt,
  error: z.string().optional(),
  postContext: RepairContextSchema.optional(),
});

/** Repair policy. */
export const RepairPolicySchema = z.object({
  anomalyType: AnomalyTypeSchema,
  minSeverity: AnomalySeveritySchema,
  actions: z.array(RepairActionSchema),
  maxRetries: nonNegativeInt,
  cooldownMs: nonNegativeInt,
});

// Type exports
export type ResourceUsage = z.infer<typeof ResourceUsageSchema>;
export type OracleHealth = z.infer<typeof OracleHealthSchema>;
export type GateState = z.infer<typeof GateStateSchema>;
export type RepairAction = z.infer<typeof RepairActionSchema>;
export type Anomaly = z.infer<typeof AnomalySchema>;
export type RepairContext = z.infer<typeof RepairContextSchema>;
export type RepairResult = z.infer<typeof RepairResultSchema>;
export type RepairPolicy = z.infer<typeof RepairPolicySchema>;
