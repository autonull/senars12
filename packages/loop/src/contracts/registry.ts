/**
 * Iteration Artifact Registry — union schemas and validation functions.
 */

import { z } from 'zod';
import {
  // Selection
  SelectionResultSchema,
  SelectionCandidateSchema,
  SelectionContextSchema,
  // Action
  ActionResultSchema,
  EffectResultSchema,
  // Judgment
  JudgmentResultSchema,
  // Contract
  ContractCheckResultSchema,
  ContractContextSchema,
  LoopContractSchema,
  // Repair
  RepairResultSchema,
  AnomalySchema,
  RepairContextSchema,
  RepairActionSchema,
  RepairPolicySchema,
  // Appraisal
  LoopAppraisalSchema,
  DimensionAppraisalSchema,
  AppraisalEvidenceSchema,
  AppraisalConfigSchema,
  AppraisalMetricsSchema,
} from './index-schemas';

/** All iteration artifact schemas. */
export const ITERATION_ARTIFACT_SCHEMAS = {
  // Selection
  SelectionResult: SelectionResultSchema,
  SelectionCandidate: SelectionCandidateSchema,
  SelectionContext: SelectionContextSchema,
  // Action
  ActionResult: ActionResultSchema,
  EffectResult: EffectResultSchema,
  // Judgment
  JudgmentResult: JudgmentResultSchema,
  // Contract
  ContractCheckResult: ContractCheckResultSchema,
  ContractContext: ContractContextSchema,
  LoopContract: LoopContractSchema,
  // Repair
  RepairResult: RepairResultSchema,
  Anomaly: AnomalySchema,
  RepairContext: RepairContextSchema,
  RepairAction: RepairActionSchema,
  RepairPolicy: RepairPolicySchema,
  // Appraisal
  LoopAppraisal: LoopAppraisalSchema,
  DimensionAppraisal: DimensionAppraisalSchema,
  AppraisalEvidence: AppraisalEvidenceSchema,
  AppraisalConfig: AppraisalConfigSchema,
  AppraisalMetrics: AppraisalMetricsSchema,
} as const;

/** Iteration artifact type names. */
export type IterationArtifactType = keyof typeof ITERATION_ARTIFACT_SCHEMAS;

/** All iteration artifacts union. */
export const AnyIterationArtifactSchema = z.union([
  SelectionResultSchema,
  SelectionCandidateSchema,
  SelectionContextSchema,
  ActionResultSchema,
  EffectResultSchema,
  JudgmentResultSchema,
  ContractCheckResultSchema,
  ContractContextSchema,
  LoopContractSchema,
  RepairResultSchema,
  AnomalySchema,
  RepairContextSchema,
  RepairActionSchema,
  RepairPolicySchema,
  LoopAppraisalSchema,
  DimensionAppraisalSchema,
  AppraisalEvidenceSchema,
  AppraisalConfigSchema,
  AppraisalMetricsSchema,
]);

export type AnyIterationArtifact = z.infer<typeof AnyIterationArtifactSchema>;

/** Get schema by type name. */
export function getIterationArtifactSchema(type: IterationArtifactType): z.ZodSchema {
  return ITERATION_ARTIFACT_SCHEMAS[type];
}

/** Validate an iteration artifact. */
export function validateIterationArtifact<T extends AnyIterationArtifact>(
  type: IterationArtifactType,
  data: unknown
): T {
  const schema = getIterationArtifactSchema(type);
  return schema.parse(data) as T;
}

/** Safely validate an iteration artifact. */
export function safeValidateIterationArtifact<T extends AnyIterationArtifact>(
  type: IterationArtifactType,
  data: unknown
): { success: true; data: T } | { success: false; error: z.ZodError } {
  const schema = getIterationArtifactSchema(type);
  const result = schema.safeParse(data);
  if (result.success) {
    return { success: true, data: result.data as T };
  }
  return { success: false, error: result.error };
}

/** Validate all iteration artifacts in an iteration result. */
export function validateIterationResult(data: {
  selection?: unknown;
  actions?: unknown[];
  judgments?: unknown[];
  contracts?: unknown[];
  repairs?: unknown[];
  appraisal?: unknown;
}): {
  success: boolean;
  errors: Record<string, z.ZodError>;
} {
  const errors: Record<string, z.ZodError> = {};

  if (data.selection) {
    const result = safeValidateIterationArtifact('SelectionResult', data.selection);
    if (!result.success) errors.selection = result.error;
  }

  if (data.actions) {
    for (let i = 0; i < data.actions.length; i++) {
      const result = safeValidateIterationArtifact('ActionResult', data.actions[i]);
      if (!result.success) errors[`actions[${i}]`] = result.error;
    }
  }

  if (data.judgments) {
    for (let i = 0; i < data.judgments.length; i++) {
      const result = safeValidateIterationArtifact('JudgmentResult', data.judgments[i]);
      if (!result.success) errors[`judgments[${i}]`] = result.error;
    }
  }

  if (data.contracts) {
    for (let i = 0; i < data.contracts.length; i++) {
      const result = safeValidateIterationArtifact('ContractCheckResult', data.contracts[i]);
      if (!result.success) errors[`contracts[${i}]`] = result.error;
    }
  }

  if (data.repairs) {
    for (let i = 0; i < data.repairs.length; i++) {
      const result = safeValidateIterationArtifact('RepairResult', data.repairs[i]);
      if (!result.success) errors[`repairs[${i}]`] = result.error;
    }
  }

  if (data.appraisal) {
    const result = safeValidateIterationArtifact('LoopAppraisal', data.appraisal);
    if (!result.success) errors.appraisal = result.error;
  }

  return {
    success: Object.keys(errors).length === 0,
    errors,
  };
}
