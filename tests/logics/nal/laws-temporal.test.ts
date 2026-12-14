/**
 * NAL laws + temporal operators (TODO17 P6 wiring) — the algebraic law
 * checks and Allen relations exercised against the kernel Truth engine.
 * The S2 tripwire pinned three false law predicates and five arithmetically
 * wrong vector expectations in laws.ts; S3 fixed both at the source (true
 * identities, formula-derived vectors), so this test now requires zero
 * failures — any regression here is a real defect, not a pin to update.
 */
import { DeterministicRNG } from '@senars/kernel/env';
import { Truth } from '@senars/kernel/truth';
import { termInterner } from '@senars/terms/kernel-terms/intern';
import { NAL_LAWS, runVerification, verifyLaws } from '@senars/logics/nal/laws';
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

  it('law generators draw from the injected RNG (seeded replay)', () => {
    const law = NAL_LAWS.find((l) => l.name === 'revision_commutativity');
    if (!law || law.arity !== 2) throw new Error('revision_commutativity law not found');
    expect(law.gen(new DeterministicRNG(42))).toEqual(law.gen(new DeterministicRNG(42)));
    expect(law.gen(new DeterministicRNG(42))).not.toEqual(law.gen(new DeterministicRNG(43)));
  });

  it('revision associativity holds just below saturation (deterministic vectors)', () => {
    // Evidence weights 99+99+99 stay under the cap weight (999) at every
    // sub-revision: the unsaturated domain the law claims (S111 — above
    // saturation the lossy MAX_CONFIDENCE branch breaks associativity).
    const a = { f: 0.9, c: 0.99 };
    const b = { f: 0.2, c: 0.99 };
    const c = { f: 0.6, c: 0.99 };
    const left = Truth.revision(Truth.revision(a, b), c);
    const right = Truth.revision(a, Truth.revision(b, c));
    expect(Math.abs(left.f - right.f)).toBeLessThan(1e-9);
    expect(Math.abs(left.c - right.c)).toBeLessThan(1e-9);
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
