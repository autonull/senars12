/**
 * Action Artifact Schemas — Zod schemas for action artifacts.
 */

import { z } from 'zod';
import { nonNegativeInt } from '@senars/config/boundary';
import { IterTermRefSchema, IterTruthRefSchema, IterTaskRefSchema, type IterTermRef, type IterTruthRef, type IterTaskRef } from './base-schemas';

/** Effect result. */
export const EffectResultSchema = z.object({
  type: z.string(),
  term: IterTermRefSchema,
  success: z.boolean(),
  newTruth: IterTruthRefSchema.optional(),
});

/** Action result. */
export const ActionResultSchema = z.object({
  actionId: z.string(),
  task: IterTaskRefSchema,
  success: z.boolean(),
  output: z.unknown().optional(),
  effects: z.array(EffectResultSchema),
  durationMs: nonNegativeInt,
  error: z.string().optional(),
});

// Type exports
export type EffectResult = z.infer<typeof EffectResultSchema>;
export type ActionResult = z.infer<typeof ActionResultSchema>;
