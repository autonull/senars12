/**
 * Shared Truth Constants — single source for NAL truth algebra parameters.
 *
 * Re-exports generic truth algebra from @senars/util/truth-algebra and adds
 * kernel-specific constants. Both the engine (kernel/truth.ts) and the verifier
 * (rules/verifier-truth-table.ts) import from here to eliminate duplication.
 */

import { clamp } from '@senars/util/numeric';
import { softSquash } from '@senars/util/numeric';
import {
  confidenceToWeight,
  WEIGHT_AT_CERTAINTY,
  weakenConfidence,
  weightToConfidence,
} from '@senars/util/truth-algebra';

/** Maximum confidence value (saturating bound). */
export const MAX_CONFIDENCE = 0.999 as const;

/** Weakening factor for confidence decay in chains. */
export const WEAKENING_FACTOR = 10;

/** Gain applied when positive feedback reinforces a truth. */
export const CONFIRM_GAIN = 1.1 as const;

/** Decay applied when negative feedback contradicts a truth. */
export const CONTRADICT_DECAY = 0.9 as const;

/** Gain/loss applied to confidence on outcome feedback. */
export const OUTCOME_GAIN = 0.1 as const;

/**
 * Normalize a truth value to valid domain [0,1] x [0, MAX_CONFIDENCE].
 * Returns a plain object (not frozen) for use in verifier truth table.
 */
export function normalizeTruth(f: number, c: number): { f: number; c: number } {
  return {
    f: clamp(isNaN(f) ? 0.5 : f, 0, 1),
    c: clamp(isNaN(c) ? 0.9 : c, 0, MAX_CONFIDENCE),
  };
}

/**
 * NAL weakening: `x / (x + k)` — the reciprocal saturation curve, for a
 * quantity with a natural ceiling that has no natural top (a visit count,
 * an uncertainty, a completion length). Re-exported from util/numeric for
 * convenience in truth algebra.
 */
export { softSquash };

/** Documented induction/abduction squash `x / (1 + 10x)` — distinct from `softSquash(x) = x/(x+1)`. */
export const weakenSquash = (x: number): number => x / (1 + WEAKENING_FACTOR * x);

// Re-export generic truth algebra functions
export { confidenceToWeight, WEIGHT_AT_CERTAINTY, weakenConfidence, weightToConfidence };

// Re-export numeric utilities commonly used with truth algebra
export { clamp, clamp01, safeDiv } from '@senars/util/numeric';