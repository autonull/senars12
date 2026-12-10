/**
 * Axiomatic quantifier semantics (TODO16 A2 honesty fixes) — the model
 * checker used to return `true` for every quantified formula and the
 * CNF conversion invented an opaque `Q_` atom for quantified bodies.
 * Both now compute: quantifiers range over the model domain, and CNF
 * conversion Skolemizes bound variables to fresh constants.
 */

import { describe, expect, it } from 'vitest';
import { termInterner } from '@senars/terms/kernel-terms/intern';
import { atom, exists, forall, type Model } from '@senars/logics/axiomatic/ast';
import { ModelFinder } from '@senars/logics/axiomatic/models';
import { toCNF } from '@senars/logics/axiomatic/cnf';

const a = termInterner.constant('a');
const b = termInterner.constant('b');
const x = termInterner.variable('x');

const model: Model = {
  domain: [a, b],
  interpretation: new Map([
    ['p', new Set([[a.value]])],
    ['q', new Set([[a.value], [b.value]])],
  ]),
};

const px = atom('p', [x]);
const qx = atom('q', [x]);

describe('ModelFinder.checkModel quantifiers', () => {
  it('resolves atoms by tuple value', () => {
    expect(ModelFinder.checkModel(model, atom('p', [a]))).toBe(true);
    expect(ModelFinder.checkModel(model, atom('p', [b]))).toBe(false);
  });

  it('evaluates ∃ over the domain', () => {
    expect(ModelFinder.checkModel(model, exists([x], px))).toBe(true);
    expect(ModelFinder.checkModel(model, exists([x], atom('r', [x])))).toBe(false);
  });

  it('evaluates ∀ over the domain', () => {
    expect(ModelFinder.checkModel(model, forall([x], qx))).toBe(true);
    expect(ModelFinder.checkModel(model, forall([x], px))).toBe(false);
  });
});

describe('toCNF quantified formulas', () => {
  it('Skolemizes bound variables instead of inventing an opaque atom', () => {
    const cnf = toCNF(forall([x], px));
    const serialized = JSON.stringify(cnf);
    expect(serialized).toContain('sk_');
    expect(serialized).not.toContain('Q_');
  });
});
