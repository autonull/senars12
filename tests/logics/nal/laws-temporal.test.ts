/**
 * NAL laws + temporal operators (TODO17 P6 wiring) — the algebraic law
 * checks and Allen relations exercised against the kernel Truth engine.
 * The S2 tripwire pinned three false law predicates and five arithmetically
 * wrong vector expectations in laws.ts; S3 fixed both at the source (true
 * identities, formula-derived vectors), so this test now requires zero
 * failures — any regression here is a real defect, not a pin to update.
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
  it('runs all law checks; all hold', () => {
    const results = verifyLaws(Truth);
    expect(results.length).toBeGreaterThan(0);
    const failing = results.filter((r) => !r.holds).map((r) => r.law).sort();
    expect(failing).toEqual([]);
  });

  it('reference vectors: all hold', () => {
    const { vectors, summary } = runVerification(Truth);
    const failing = vectors.filter((r) => !r.holds).map((r) => r.law).sort();
    expect(failing).toEqual([]);
    expect(summary.failed).toBe(0);
    expect(summary.passed).toBe(summary.total);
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
