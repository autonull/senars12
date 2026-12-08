import { describe, expect, it } from 'vitest';
import {
  BUILTIN_PROJECTION_HANDLERS,
  createProjectionEngine,
  specDigest,
  type ProjectionHandler,
} from '../../../src/admit/projections';
import { Connective, isCompound } from '../../../src/logics/axiomatic/ast';
import { termFactory } from '../../../src/terms/kernel-terms';
import { termInterner, TermOp, type Term } from '../../../src/terms/kernel-terms/intern';
import { createRootStamp } from '../../../src/kernel/stamp';
import { verifyProjectionNoLaundering } from '../../../src/verification/laws/projection-no-laundering';
import { VERIFIER_TRUTH_TABLE } from '../../../src/rules/verifier-truth-table';

/**
 * Unified projection engine (TODO15 §1.4/S2e slice B): one engine over genome
 * specs — term substitution + verifier-table truth, cross-logic handlers with
 * ceiling-clamped truth (the old verbatim-truth laundering is gone),
 * certificate-required refusal, K9 records that pass the no-laundering law.
 */
const a = termFactory.variable('a');
const b = termFactory.variable('b');
const implication = termFactory.implication(a, b);
const stamp = createRootStamp({ evidenceRefs: [{ kind: 'PRIMARY', originId: 'obs-1' }] });

describe('term specs', () => {
  const engine = createProjectionEngine();

  it('deduction substitutes the conclusion and matches the verifier table', () => {
    const premises = [
      { term: implication, truth: { f: 0.9, c: 0.8 } },
      { term: a, truth: { f: 1, c: 0.9 } },
    ];
    const output = engine.apply('proj-deduction', premises);
    expect(output?.term).toBe(b);
    const [f, c] = VERIFIER_TRUTH_TABLE.BINARY_TRUTH.deduction!(0.9, 1, 0.8, 0.9);
    expect(output?.truth).toEqual({ f, c });
    expect(verifyProjectionNoLaundering([output!.record]).holds).toBe(true);
  });

  it('contraposition instantiates the negated template', () => {
    const output = engine.apply('proj-contraposition', [
      { term: implication, truth: { f: 0.9, c: 0.8 } },
      { term: termFactory.negation(b), truth: { f: 0.2, c: 0.7 } },
    ]);
    expect(output?.term?.op).toBe(TermOp.IMPLICATION);
    if (!output?.term) throw new Error('expected conclusion term');
    const args = (output.term as { args: Term[] }).args;
    expect(args[0]?.op).toBe(TermOp.NEGATION);
  });

  it('clamps reinforce confidence at the ceiling (K9: no minted confidence)', () => {
    const output = engine.apply('proj-reinforce', [{ term: a, truth: { f: 0.5, c: 0.4 } }]);
    expect(output?.truth.c).toBeLessThanOrEqual(0.4 + 1e-9);
    expect(output?.term).toBe(a);
  });

  it('refuses arity mismatches with null, not a fabricated output', () => {
    expect(engine.apply('proj-deduction', [{ term: a, truth: { f: 1, c: 1 } }])).toBeNull();
    expect(engine.apply('no-such-spec', [{ term: a, truth: { f: 1, c: 1 } }])).toBeNull();
  });
});

describe('cross-logic specs', () => {
  const engine = createProjectionEngine();
  const inheritance = termInterner.compound(TermOp.INHERITANCE, a, b);

  it('projects inheritance to implication with ceiling-clamped truth and certificate', () => {
    const output = engine.projectCrossLogic(
      { term: inheritance, truth: { f: 1, c: 0.8 }, stamp },
      'nal',
      'axiomatic'
    );
    expect(output).not.toBeNull();
    expect(isCompound(output!.formula!)).toBe(true);
    if (isCompound(output!.formula!)) {
      expect(output!.formula.connective).toBe(Connective.IMPLIES);
    }
    expect(output!.truth.c).toBeCloseTo(0.8 * 0.95, 10); // ceiling applied — laundering fixed
    expect(output!.certificate).toContain('proj_nal_ax_inh_imp');
    expect(verifyProjectionNoLaundering([output!.record]).holds).toBe(true);
  });

  it('refuses directions with no spec (FUZZY_TO_NAL) as typed null', () => {
    expect(
      engine.projectCrossLogic({ term: a, truth: { f: 1, c: 1 } }, 'fuzzy', 'nal')
    ).toBeNull();
  });

  it('refuses certificate-required outputs whose handler mints no certificate', () => {
    const bare: Record<string, ProjectionHandler> = {
      ...BUILTIN_PROJECTION_HANDLERS,
      nal_inheritance_to_implication: (input) => ({
        formula: BUILTIN_PROJECTION_HANDLERS.nal_inheritance_to_implication!(input).formula,
        truth: input.truth,
      }),
    };
    const strict = createProjectionEngine(undefined, bare);
    expect(() =>
      strict.apply('nal_inheritance_to_implication', [{ term: inheritance, truth: { f: 1, c: 1 }, stamp }])
    ).toThrow(/requires a certificate/);
  });
});

describe('spec integrity', () => {
  it('all 22 genome specs verify; digests are stable and pin mismatches', () => {
    const engine = createProjectionEngine();
    expect(engine.verifySpecs()).toEqual({ verified: expect.arrayContaining(['proj-deduction']), failed: [] });
    expect(engine.verifySpecs().verified).toHaveLength(22);
    const digest = engine.digestOf('proj-deduction');
    expect(digest).toMatch(/^[0-9a-f]{64}$/);

    const bad = createProjectionEngine({
      'proj-bad': {
        from: 'nal',
        to: 'nal',
        conditionAST: { kind: 'arity', count: 1 },
        truthParams: { ceiling: 1, fnName: 'no-such-fn' },
        fragment: 'nal',
        version: 1,
        digest: 'deadbeef',
      },
    });
    const report = bad.verifySpecs();
    expect(report.failed.map((f) => f.id)).toEqual(['proj-bad']);
    expect(() => bad.apply('proj-bad', [{ term: a, truth: { f: 1, c: 1 } }])).toThrow(/invalid/);
    expect(specDigest(engine.getSpecs().get('proj-deduction')!)).toBe(digest);
  });
});
