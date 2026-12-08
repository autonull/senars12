import { describe, expect, it } from 'vitest';
import { createProjectionEngine } from '@senars/admit/projections';
import { termInterner, TermOp, type Term } from '@senars/terms/kernel-terms/intern';
import { createRootStamp } from '@senars/kernel/stamp';
import {
  verifyProjectionInverseRoundTrip,
  type InverseRoundTripRecord,
} from '@senars/verification/laws/projection-inverse-roundtrip';

/**
 * Inverse-pair round-trip obligations (S2e follow-up, K10): cross-logic
 * handler pairs declare `inverseOf` on their genome specs; forward-then-
 * inverse must restore the original term without minting confidence.
 */
const a = termInterner.variable('a');
const b = termInterner.variable('b');
const cVar = termInterner.variable('c');
const stamp = createRootStamp({ evidenceRefs: [{ kind: 'PRIMARY', originId: 'obs-1' }] });
const truth = { f: 1, c: 0.8 };

const engine = createProjectionEngine();

/** Canonical string for interned terms (op-string twins; `serializeTerm` is for public Terms). */
const canonical = (term: Term): string => {
  if (term.op === TermOp.VARIABLE) return term.name;
  if (term.op === TermOp.CONSTANT) return term.value;
  return `(${term.args.map(canonical).join(` ${term.op} `)})`;
};

/** Serialize a pseudo-formula result back to the term string its predicate names. */
const COPULA: Readonly<Record<string, string>> = {
  inheritance: '-->',
  similarity: '<->',
  conjunction: '&',
};
const pseudoToString = (formula: { predicate: string; args: readonly Term[] }): string => {
  const copula = COPULA[formula.predicate] ?? formula.predicate;
  return `(${formula.args.map(canonical).join(` ${copula} `)})`;
};

const roundTrip = (
  forwardId: string,
  inverseId: string,
  term: Term
): InverseRoundTripRecord => {
  const fwd = engine.projectCrossLogic({ term, truth, stamp }, 'nal', 'axiomatic');
  if (!fwd?.formula) throw new Error(`forward ${forwardId} produced no formula`);
  const inv = engine.projectCrossLogic(
    { formula: fwd.formula, truth: fwd.truth, stamp },
    'axiomatic',
    'nal'
  );
  if (!inv?.formula) throw new Error(`inverse ${inverseId} produced no formula`);
  return {
    forwardSpecId: forwardId,
    inverseSpecId: inverseId,
    originalTerm: canonical(term),
    roundTrippedTerm: pseudoToString(inv.formula),
    originalTruth: truth,
    roundTrippedTruth: inv.truth,
  };
};

describe('projection inverse pairs (K10)', () => {
  it('inheritance <-> implication round-trips', () => {
    const term = termInterner.compound(TermOp.INHERITANCE, a, b);
    const record = roundTrip('nal_inheritance_to_implication', 'ax_implication_to_inheritance', term);
    expect(record.roundTrippedTerm).toBe(canonical(term));
    expect(verifyProjectionInverseRoundTrip([record]).holds).toBe(true);
  });

  it('similarity <-> equivalence round-trips', () => {
    const term = termInterner.compound(TermOp.SIMILARITY, a, b);
    const record = roundTrip('nal_similarity_to_equivalence', 'ax_equivalence_to_similarity', term);
    expect(record.roundTrippedTerm).toBe(canonical(term));
    expect(verifyProjectionInverseRoundTrip([record]).holds).toBe(true);
  });

  it('conjunction <-> and round-trips for binary and ternary conjunctions', () => {
    for (const term of [
      termInterner.compound(TermOp.CONJUNCTION, a, b),
      termInterner.compound(TermOp.CONJUNCTION, a, b, cVar),
    ]) {
      const record = roundTrip('nal_conjunction_to_and', 'ax_and_to_conjunction', term);
      expect(record.roundTrippedTerm).toBe(canonical(term));
      expect(verifyProjectionInverseRoundTrip([record]).holds).toBe(true);
    }
  });

  it('the law refuses a tampered round-trip record', () => {
    const term = termInterner.compound(TermOp.INHERITANCE, a, b);
    const honest = roundTrip('nal_inheritance_to_implication', 'ax_implication_to_inheritance', term);
    const tampered: InverseRoundTripRecord = {
      ...honest,
      roundTrippedTerm: '(a --> c)',
      roundTrippedTruth: { f: 1, c: 0.99 },
    };
    const verdict = verifyProjectionInverseRoundTrip([tampered]);
    expect(verdict.holds).toBe(false);
    if (!verdict.holds) expect(verdict.counterexample?.['clause']).toBe('term-restoration');
  });
});
