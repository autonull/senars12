/**
 * NAL laws + temporal operators (TODO17 P6 wiring) — the algebraic law
 * checks and Allen relations exercised against the kernel Truth engine.
 * The three failing law checks and five failing reference vectors are
 * pinned by name as known specification defects in laws.ts (r1 equals r2
 * in their counterexamples — the check predicates, not nondeterminism);
 * fixing either side must update this tripwire consciously.
 */
import { Truth } from '@senars/kernel/truth';
import { termInterner } from '@senars/terms/kernel-terms/intern';
import { runVerification, verifyLaws } from '@senars/logics/nal/laws';
import {
  AllenRelation,
  allenRelation,
  createTemporalTerm,
  getTemporalComponents,
  isTemporal,
  TemporalOp,
} from '@senars/logics/nal/temporal';
import { describe, expect, it } from 'vitest';

describe('NAL laws', () => {
  it('runs all law checks; exactly the three known specification defects fail', () => {
    const results = verifyLaws(Truth);
    expect(results.length).toBeGreaterThan(0);
    const failing = results.filter((r) => !r.holds).map((r) => r.law).sort();
    expect(failing).toEqual([
      'deduction_preserves_true_frequency',
      'detachment_deduction',
      'induction_abduction_same_premises',
    ]);
  });

  it('reference vectors: exactly the five known mismatches fail', () => {
    const { vectors, summary } = runVerification(Truth);
    const failing = vectors.filter((r) => !r.holds).map((r) => r.law).sort();
    expect(failing).toEqual([
      'ref_vector_abduction:0.5,0.9,0.5,0.9',
      'ref_vector_abduction:1,0.9,1,0.9',
      'ref_vector_induction:0.5,0.9,0.5,0.9',
      'ref_vector_induction:1,0.9,1,0.9',
      'ref_vector_revision:0.8,0.7,0.7,0.8',
    ]);
    expect(summary.failed).toBe(8);
    expect(summary.passed).toBe(summary.total - 8);
  });
});

describe('temporal operators', () => {
  it('builds temporal terms and reads components back', () => {
    const a = termInterner.constant('a');
    const b = termInterner.constant('b');
    const term = createTemporalTerm(TemporalOp.SEQUENTIAL, a, b);
    expect(isTemporal(term)).toBe(true);
    expect(getTemporalComponents(term)?.map((t) => termInterner.format(t))).toEqual(['a', 'b']);
    expect(isTemporal(a)).toBe(false);
    expect(getTemporalComponents(a)).toBeNull();
  });

  it('allenRelation classifies interval relations', () => {
    expect(allenRelation({ start: 0, end: 5 }, { start: 3, end: 8 })).toBe(AllenRelation.OVERLAPS);
    expect(allenRelation({ start: 0, end: 3 }, { start: 5, end: 8 })).toBe(AllenRelation.BEFORE);
    expect(allenRelation({ start: 0, end: 5 }, { start: 5, end: 9 })).toBe(AllenRelation.MEETS);
    expect(allenRelation({ start: 0, end: 9 }, { start: 2, end: 4 })).toBe(AllenRelation.CONTAINS);
    expect(allenRelation({ start: 2, end: 4 }, { start: 2, end: 4 })).toBe(AllenRelation.EQUALS);
  });
});
