/**
 * Genome Primitive Validators — String templates for code generation.
 *
 * Canonical source: src/config/boundary.ts — keep in sync.
 * These are string templates used by code generators to produce Zod schemas.
 */

export const primitives = {
  uuid: 'z.string().uuid()',
  nonEmpty: 'z.string().min(1)',
  nonNegativeInt: 'z.number().int().nonnegative()',
  positiveInt: 'z.number().int().positive()',
  unitInterval: 'z.number().min(0).max(1)',
  signedUnitInterval: 'z.number().min(-1).max(1)',
  timestamp: 'z.number().int().positive()',
} as const;

export type Primitives = typeof primitives;
