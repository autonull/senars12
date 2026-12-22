/**
 * Judgment Artifact Schemas — Zod schemas for judgment artifacts.
 */

import { z } from 'zod';
import { unitInterval } from '@senars/config/boundary';
import { IterTaskRefSchema, type IterTaskRef } from './base-schemas';

/** Judgment result. */
export const JudgmentResultSchema = z.object({
  judgmentId: z.string(),
  task: IterTaskRefSchema,
  score: unitInterval,
  confidence: unitInterval,
  details: z.record(z.string(), z.unknown()),
});

// Type exports
export type JudgmentResult = z.infer<typeof JudgmentResultSchema>;
