/**
 * Kernel term reduction (TODO17 P6 wiring) — NNF conversion (implication
 * elimination, De Morgan, double negation) and normal-form checkers over
 * propositional terms built through the kernel term interner (the same
 * factory reduce.ts consumes).
 */
import { getLiterals, isCNF, isDNF, isNNF, toCNF, toDNF, toNNF } from '@senars/kernel/reduce';
import { termInterner, TermOp } from '@senars/terms/kernel-terms/intern';
import type { Term } from '@senars/terms/kernel-terms/intern';
import { describe, expect, it } from 'vitest';

const a = termInterner.constant('a');
const b = termInterner.constant('b');
const c = termInterner.constant('c');
const fmt = (t: Term): string => termInterner.format(t);
const neg = (t: Term): Term => termInterner.negation(t);
const conj = (...args: Term[]): Term => termInterner.compound(TermOp.CONJUNCTION, ...args);
const disj = (...args: Term[]): Term => termInterner.compound(TermOp.DISJUNCTION, ...args);
const impl = (x: Term, y: Term): Term => termInterner.compound(TermOp.IMPLICATION, x, y);

describe('kernel reduce normal forms', () => {
  it('toNNF eliminates implication and pushes negation inward (De Morgan)', () => {
    const nnf = toNNF(impl(conj(a, b), c));
    expect(isNNF(nnf)).toBe(true);
    expect(fmt(nnf)).not.toContain('==>');
  });

  it('toNNF cancels double negation', () => {
    const nnf = toNNF(neg(neg(a)));
    expect(isNNF(nnf)).toBe(true);
    expect(fmt(nnf)).toBe(fmt(a));
  });

  it('toCNF distributes disjunction over conjunction', () => {
    const cnf = toCNF(disj(conj(a, b), c));
    expect(isCNF(cnf)).toBe(true);
  });

  it('toDNF distributes conjunction over disjunction', () => {
    const dnf = toDNF(conj(disj(a, b), c));
    expect(isDNF(dnf)).toBe(true);
  });

  it('getLiterals collects the distinct atoms', () => {
    const form = toNNF(impl(conj(a, b), disj(a, neg(c))));
    const atoms = new Set(
      getLiterals(form).map((t) => termInterner.format(t).replace(/^[!(-]+|[)]$/g, ''))
    );
    expect([...atoms].sort()).toEqual(['a', 'b', 'c']);
  });
});
