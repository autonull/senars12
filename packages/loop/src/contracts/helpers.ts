/**
 * Contract Helpers — shared helper functions for producers.
 */

import type { z } from 'zod';
import type { Term } from '@senars/terms/kernel-terms';
import type { Truth } from '@senars/kernel/truth';
import {
  type TermRefSchema,
  type TruthRefSchema,
} from './schemas';

/** Create a term reference from a Term. */
export function termRef(term: Term): z.infer<typeof TermRefSchema> {
  return {
    term: term.toString(),
    hash: String(term.hash ?? ''),
  };
}

/** Create a truth reference from a Truth. */
export function truthRef(truth: Truth): z.infer<typeof TruthRefSchema> {
  return {
    frequency: truth.f,
    confidence: truth.c,
  };
}

/** Get current timestamp. */
export function now(): number {
  return Date.now();
}
