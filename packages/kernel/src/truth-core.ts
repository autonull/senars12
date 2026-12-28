/**
 * Kernel Truth — the NAL truth algebra.
 *
 * Truth values are pairs (f, c) where:
 * - f = frequency [0,1]: proportion of positive evidence
 * - c = confidence [0,1]: amount of evidence relative to horizon
 *
 * All operations saturate at boundaries; no operation throws on valid input.
 */

import { clamp, clamp01, safeDiv } from '@senars/util/numeric';
import { SenarsError } from '@senars/errors/senars-error';
import {
  CONFIRM_GAIN,
  CONTRADICT_DECAY,
  confidenceToWeight,
  MAX_CONFIDENCE,
  OUTCOME_GAIN,
  softSquash,
  WEAKENING_FACTOR,
  weightToConfidence,
  weakenConfidence,
  weakenSquash,
} from './truth-constants';
import type { Confidence, Frequency, TruthLike, TruthValue } from './types';

// Re-export TruthValue from types
export type { TruthValue } from './types';

/** Truth value type. */
export type Truth = {
  readonly f: Frequency;
  readonly c: Confidence;
};

/** Normalize a truth value to valid domain. */
export const normalizeTruth = (f: number, c: number): Truth =>
  Object.freeze({
    f: clamp(isNaN(f) ? 0.5 : f, 0, 1) as Frequency,
    c: clamp(isNaN(c) ? 0.9 : c, 0, MAX_CONFIDENCE) as Confidence,
  });

/** Alias for normalizeTruth (test compatibility). */
export const normalize = normalizeTruth;

/** Create a truth value with validation. */
export const createTruth = (f: number, c: number): Truth => {
  if (c > MAX_CONFIDENCE) {
    throw new SenarsError(`Confidence ${c} exceeds maximum ${MAX_CONFIDENCE}`, 'VALIDATION_ERROR', {
      confidence: c,
      maxConfidence: MAX_CONFIDENCE,
    });
  }
  return normalizeTruth(f, c);
};

/** Truth constants. */
export const Truth: {
  readonly TRUE: Truth;
  readonly FALSE: Truth;
  readonly NEUTRAL: Truth;
  readonly MAX_CONFIDENCE: number;
  readonly WEAKENING_FACTOR: number;
  readonly fromUnknown: (t: TruthLike | undefined, fallback?: Truth) => Truth;
  readonly create: (f: number, c: number) => Truth;
  readonly normalize: (f: number, c: number) => Truth;
  readonly negation: (t: Truth) => Truth;
  readonly conversion: (t: Truth) => Truth;
  readonly attention: (t: Truth) => number;
  readonly expectation: (t: Truth) => number;
  readonly harshness: (t: Truth) => number;
  readonly analogy: (t1: Truth, t2: Truth) => Truth;
  readonly resemblance: (t1: Truth, t2: Truth) => Truth;
  readonly intersection: (t1: Truth, t2: Truth) => Truth;
  readonly union: (t1: Truth, t2: Truth) => Truth;
  readonly conjunction: (t1: Truth, t2: Truth) => Truth;
  readonly disjunction: (t1: Truth, t2: Truth) => Truth;
  readonly comparison: (t1: Truth, t2: Truth) => Truth;
  readonly contraposition: (t1: Truth, t2: Truth) => Truth;
  readonly subtract: (t1: Truth, t2: Truth) => Truth;
  readonly diff: (t1: Truth, t2: Truth) => Truth;
  readonly exemplification: (t1: Truth, t2: Truth) => Truth;
  readonly sameness: (t1: Truth, t2: Truth) => Truth;
  readonly deduction: (t1: Truth, t2: Truth) => Truth;
  readonly deductionWeak: (t1: Truth, t2: Truth) => Truth | null;
  readonly induction: (t1: Truth, t2: Truth) => Truth;
  readonly abduction: (t1: Truth, t2: Truth) => Truth;
  readonly detachment: (t1: Truth, t2: Truth) => Truth;
  readonly revision: (t1: Truth, t2: Truth) => Truth;
  readonly revisionWeak: (t1: Truth, t2: Truth) => Truth;
  readonly choice: (t1: Truth, t2: Truth) => Truth;
  readonly structuralDeduction: (t: Truth) => Truth;
  readonly structuralReduction: (t: Truth) => Truth;
  readonly damp: (t: Truth, factor: number) => Truth;
  readonly reinforce: (t: Truth) => Truth;
  readonly contradict: (t: Truth) => Truth;
  readonly isStronger: (t1: Truth, t2: Truth) => boolean;
  readonly weak: (c: number) => number;
  readonly c2w: (c: number) => number;
  readonly w2c: (w: number) => number;
  readonly serialize: (t: Truth) => string;
  readonly format: (t: Truth, fractionDigits?: number) => string;
  readonly deserialize: (s: string) => Truth | null;
  readonly equals: (t1: Truth, t2: Truth, epsilon?: number) => boolean;
  readonly compare: (t1: Truth, t2: Truth) => number;
  readonly deductionChain: (t1: Truth, t2: Truth, steps: number) => Truth;
  readonly inductionChain: (
    t1: Truth,
    t2: Truth,
    steps: number,
    independence?: 'independent' | 'dependent' | 'unknown'
  ) => Truth;
  readonly abductionChain: (
    t1: Truth,
    t2: Truth,
    steps: number,
    independence?: 'independent' | 'dependent' | 'unknown'
  ) => Truth;
  readonly conversionChain: (t: Truth, steps: number) => Truth;
} = {
  TRUE: Object.freeze({ f: 1.0 as Frequency, c: 0.9 as Confidence }) as Truth,
  FALSE: Object.freeze({ f: 0.0 as Frequency, c: 0.9 as Confidence }) as Truth,
  NEUTRAL: Object.freeze({ f: 0.5 as Frequency, c: 0.9 as Confidence }) as Truth,
  MAX_CONFIDENCE,
  WEAKENING_FACTOR,

  /** Create from unknown input. */
  fromUnknown: (t: TruthLike | undefined, fallback: Truth = Truth.NEUTRAL): Truth => {
    if (!t) return fallback;
    return 'f' in t && 'c' in t ? (t as Truth) : normalizeTruth(t.frequency, t.confidence);
  },

  /** Normalize a truth value (clamp to valid domain). */
  normalize: normalizeTruth,

  /** Create a truth value with validation. Alias for createTruth (test compatibility). */
  create: createTruth,

  /** Negation: ~(f, c) = (1-f, c). */
  negation: (t: Truth): Truth => normalizeTruth(1 - t.f, t.c),

  /** Conversion: (f, c) -> (f, f*c). */
  conversion: (t: Truth): Truth => normalizeTruth(t.f, t.f * t.c),

  /** Attention/salience: f * c. Not a truth value, but a scalar for ranking. */
  attention: (t: Truth): number => t.f * t.c,

  /** Expectation: c * (f - 0.5) + 0.5. Signed confidence. */
  expectation: (t: Truth): number => t.c * (t.f - 0.5) + 0.5,

  /** Harshness: combination of expectation and confidence. */
  harshness: (t: Truth): number => {
    const exp = Truth.expectation(t);
    return (1 - t.c) * (1 - exp) + t.c * exp;
  },

  /** Comparison (analogy): (f1*f2, c1*c2). */
  analogy: (t1: Truth, t2: Truth): Truth => normalizeTruth(t1.f * t2.f, t1.c * t2.c),

  /** Resemblance: ((f1+f2)/2, c1*c2). */
  resemblance: (t1: Truth, t2: Truth): Truth => normalizeTruth((t1.f + t2.f) / 2, t1.c * t2.c),

  /** Intersection (conjunction): (f1*f2, c1*c2). */
  intersection: (t1: Truth, t2: Truth): Truth => normalizeTruth(t1.f * t2.f, t1.c * t2.c),

  /** Union (disjunction): (1-(1-f1)*(1-f2), c1*c2). */
  union: (t1: Truth, t2: Truth): Truth => normalizeTruth(1 - (1 - t1.f) * (1 - t2.f), t1.c * t2.c),

  /** Alias for intersection (conjunction). */
  conjunction: (t1: Truth, t2: Truth): Truth => Truth.intersection(t1, t2),

  /** Alias for union (disjunction). */
  disjunction: (t1: Truth, t2: Truth): Truth => Truth.union(t1, t2),

  /** Comparison (analogy with normalized frequency): f1*f2 / (f1*f2 + (1-f1)*(1-f2)). */
  comparison: (t1: Truth, t2: Truth): Truth => {
    const fProd = t1.f * t2.f;
    const denom = fProd + (1 - t1.f) * (1 - t2.f);
    return normalizeTruth(denom === 0 ? 0.5 : fProd / denom, t1.c * t2.c);
  },

  /** Contraposition: (f2*(1-f1)) / (f2*(1-f1) + (1-f2)*f1). */
  contraposition: (t1: Truth, t2: Truth): Truth => {
    const cf = t2.f * (1 - t1.f);
    const denom = cf + (1 - t2.f) * t1.f;
    return normalizeTruth(denom === 0 ? 0.5 : cf / denom, t1.c * t2.c);
  },

  /** Subtract: clamp(f1 - f2, 0, 1), c1*c2. */
  subtract: (t1: Truth, t2: Truth): Truth =>
    normalizeTruth(clamp01(t1.f - t2.f), t1.c * t2.c),

  /** Diff: |f1 - f2|, c1*c2. */
  diff: (t1: Truth, t2: Truth): Truth =>
    normalizeTruth(Math.abs(t1.f - t2.f), t1.c * t2.c),

  /** Exemplification: (f1*f2, softSquash(c1)*c1*c2*f1*f2). */
  exemplification: (t1: Truth, t2: Truth): Truth =>
    normalizeTruth(t1.f * t2.f, softSquash(t1.c) * t1.c * t2.c * t1.f * t2.f),

  /** Sameness: 1 - |f1 - f2|, c1*c2. */
  sameness: (t1: Truth, t2: Truth): Truth =>
    normalizeTruth(1 - Math.abs(t1.f - t2.f), t1.c * t2.c),

  /** Deduction (inheritance): (f1*f2, c1*c2). */
  deduction: (t1: Truth, t2: Truth): Truth => normalizeTruth(t1.f * t2.f, t1.c * t2.c),

  /** Deduction with weakening: c -> softSquash(c). */
  deductionWeak: (t1: Truth, t2: Truth): Truth | null => {
    const res = Truth.deduction(t1, t2);
    return createTruth(res.f, softSquash(res.c, WEAKENING_FACTOR));
  },

  /** Induction: (f2, weakenSquash(f2*c1*c2)). */
  induction: (t1: Truth, t2: Truth): Truth =>
    normalizeTruth(t2.f, weakenSquash(t2.f * t1.c * t2.c)),

  /** Abduction: (f1, weakenSquash(f1*c1*c2)). */
  abduction: (t1: Truth, t2: Truth): Truth =>
    normalizeTruth(t1.f, weakenSquash(t1.f * t1.c * t2.c)),

  /** Detachment: (f2, f1*c1*c2). */
  detachment: (t1: Truth, t2: Truth): Truth => normalizeTruth(t2.f, t1.f * t1.c * t2.c),

  /** Revision (evidence merging): weighted by confidence. */
  revision: (t1: Truth, t2: Truth): Truth => {
    const w1 = confidenceToWeight(t1.c);
    const w2 = confidenceToWeight(t2.c);
    const w = w1 + w2;
    const newC = weightToConfidence(w);

    if (newC > MAX_CONFIDENCE) {
      return normalizeTruth((t1.f * t1.c + t2.f * t2.c) / (t1.c + t2.c), MAX_CONFIDENCE);
    }
    return normalizeTruth((t1.f * w1 + t2.f * w2) / w, newC);
  },

  /** Weak revision (for induction/abduction chains). */
  revisionWeak: (t1: Truth, t2: Truth): Truth => {
    const w1 = confidenceToWeight(t1.c) / WEAKENING_FACTOR;
    const w2 = confidenceToWeight(t2.c) / WEAKENING_FACTOR;
    const w = w1 + w2;
    return normalizeTruth((t1.f * w1 + t2.f * w2) / w, weightToConfidence(w));
  },

  /** Choice: select truth with higher expectation. */
  choice: (t1: Truth, t2: Truth): Truth =>
    Truth.expectation(t1) > Truth.expectation(t2) ? t1 : t2,

  /** Structural deduction: (f*f, softSquash(c)*c). */
  structuralDeduction: (t: Truth): Truth => normalizeTruth(t.f * t.f, softSquash(t.c) * t.c),

  /** Structural reduction: (f, softSquash(c)). */
  structuralReduction: (t: Truth): Truth =>
    normalizeTruth(t.f, softSquash(t.c, WEAKENING_FACTOR)),

  /** Confidence decay. */
  damp: (t: Truth, factor: number): Truth => normalizeTruth(t.f, t.c * factor),

  /** Reinforce from positive feedback. */
  reinforce: (t: Truth): Truth => normalizeTruth(t.f * CONFIRM_GAIN, t.c + OUTCOME_GAIN),

  /** Contradict from negative feedback. */
  contradict: (t: Truth): Truth => normalizeTruth(t.f * CONTRADICT_DECAY, t.c + OUTCOME_GAIN),

  /** Check if t1 is stronger than t2. */
  isStronger: (t1: Truth, t2: Truth): boolean => Truth.expectation(t1) > Truth.expectation(t2),

  /** Weakening function: c / (c + WEAKENING_FACTOR). */
  weak: (c: number): number => weakenConfidence(c, WEAKENING_FACTOR),

  /** Confidence to weight. */
  c2w: confidenceToWeight,

  /** Weight to confidence. */
  w2c: weightToConfidence,

  /** Serialize to string. */
  serialize: (t: Truth): string => `%${t.f.toFixed(4)};${t.c.toFixed(4)}%`,

  /** Format for display. */
  format: (t: Truth, fractionDigits = 2): string =>
    `%${t.f.toFixed(fractionDigits)};${t.c.toFixed(fractionDigits)}%`,

  /** Deserialize from string. */
  deserialize: (s: string): Truth | null => {
    const match = /%([\d.]+);([\d.]+)%/.exec(s);
    if (!match) return null;
    return createTruth(parseFloat(match[1]!), parseFloat(match[2]!));
  },

  /** Equality with epsilon. */
  equals: (t1: Truth, t2: Truth, epsilon = 1e-3): boolean =>
    Math.abs(t1.f - t2.f) < epsilon && Math.abs(t1.c - t2.c) < epsilon,

  /** Compare by expectation. */
  compare: (t1: Truth, t2: Truth): number => {
    const diff = Truth.expectation(t1) - Truth.expectation(t2);
    return Math.abs(diff) < 1e-9 ? 0 : diff > 0 ? 1 : -1;
  },

  /** Deduction chain. */
  deductionChain: (t1: Truth, t2: Truth, steps: number): Truth => {
    let result = Truth.deduction(t1, t2);
    for (let i = 1; i < steps; i++) {
      result = Truth.deduction(result, t2);
    }
    return result;
  },

  /** Induction chain with revision. */
  inductionChain: (
    t1: Truth,
    t2: Truth,
    steps: number,
    independence: 'independent' | 'dependent' | 'unknown' = 'unknown'
  ): Truth => {
    let result = Truth.induction(t1, t2);
    for (let i = 1; i < steps; i++) {
      const contribution = Truth.induction(t1, t2);
      if (independence === 'unknown') {
        result = contribution;
      } else {
        result = Truth.revision(result, contribution);
      }
    }
    return result;
  },

  /** Abduction chain with revision. */
  abductionChain: (
    t1: Truth,
    t2: Truth,
    steps: number,
    independence: 'independent' | 'dependent' | 'unknown' = 'unknown'
  ): Truth => {
    let result = Truth.abduction(t1, t2);
    for (let i = 1; i < steps; i++) {
      const contribution = Truth.abduction(t1, t2);
      if (independence === 'unknown') {
        result = contribution;
      } else {
        result = Truth.revision(result, contribution);
      }
    }
    return result;
  },

  /** Conversion chain. */
  conversionChain: (t: Truth, steps: number): Truth => {
    let result = t;
    for (let i = 0; i < steps; i++) {
      result = Truth.conversion(result);
    }
    return result;
  },
} as const;
