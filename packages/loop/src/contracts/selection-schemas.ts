/**
 * Selection Artifact Schemas — Zod schemas for selection artifacts.
 */

import { z } from 'zod';
import {
  nonNegativeInt,
  unitInterval,
} from '@senars/config/boundary';
import {
  IterIdSchema,
  IterTaskRefSchema,
  SelectionStrategySchema,
  type IterId,
  type IterTaskRef,
  type SelectionStrategy,
} from './base-schemas';

/** Selection evidence. */
export const SelectionEvidenceSchema = z.object({
  source: z.enum(['faculty', 'oracle', 'memory', 'rule']),
  description: z.string(),
  strength: unitInterval,
});

/** Selection candidate. */
export const SelectionCandidateSchema = z.object({
  id: IterIdSchema,
  action: IterTaskRefSchema,
  utility: z.number(),
  voi: unitInterval,
  confidence: unitInterval,
  sourceFaculty: z.string(),
  evidence: z.array(SelectionEvidenceSchema),
  cost: nonNegativeInt,
  risk: unitInterval,
  priority: z.number(),
});

/** Scored candidate. */
export const ScoredCandidateSchema = z.object({
  candidate: SelectionCandidateSchema,
  score: z.number(),
  rank: nonNegativeInt,
});

/** Selection metadata. */
export const SelectionMetadataSchema = z.object({
  candidatesConsidered: nonNegativeInt,
  durationMs: nonNegativeInt,
  explored: z.boolean(),
  explorationParam: z.number(),
});

/** Selection result. */
export const SelectionResultSchema = z.object({
  selected: SelectionCandidateSchema.nullable(),
  scored: z.array(ScoredCandidateSchema),
  strategy: SelectionStrategySchema,
  metadata: SelectionMetadataSchema,
});

/** Selection record for history. */
export const SelectionRecordSchema = z.object({
  iteration: nonNegativeInt,
  candidateId: IterIdSchema,
  strategy: SelectionStrategySchema,
  outcome: z
    .object({
      success: z.boolean(),
      actualUtility: z.number(),
      actualCost: z.number(),
      reward: z.number(),
    })
    .optional(),
});

/** Selection context. */
export const SelectionContextSchema = z.object({
  candidates: z.array(SelectionCandidateSchema),
  beliefs: z.array(IterTaskRefSchema),
  goals: z.array(IterTaskRefSchema),
  budget: nonNegativeInt,
  urgency: unitInterval,
  riskTolerance: unitInterval,
  iteration: nonNegativeInt,
  history: z.array(SelectionRecordSchema),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

// Type exports
export type SelectionEvidence = z.infer<typeof SelectionEvidenceSchema>;
export type SelectionCandidate = z.infer<typeof SelectionCandidateSchema>;
export type ScoredCandidate = z.infer<typeof ScoredCandidateSchema>;
export type SelectionMetadata = z.infer<typeof SelectionMetadataSchema>;
export type SelectionResult = z.infer<typeof SelectionResultSchema>;
export type SelectionRecord = z.infer<typeof SelectionRecordSchema>;
export type SelectionContext = z.infer<typeof SelectionContextSchema>;
