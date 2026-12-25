import { Truth, type TruthValue } from '@senars/kernel/truth';
import type { LawResult } from './types';

interface LawSpec {
  law: string;
  pass: string;
  fail: string;
  severity: 'critical' | 'major';
}

/** Record a law result from a test that returns the first counterexample (or undefined). */
function checkLaw(results: LawResult[], spec: LawSpec, test: () => unknown): void {
  const counterexample = test();
  results.push(
    counterexample === undefined
      ? { law: spec.law, holds: true, description: spec.pass, severity: spec.severity }
      : { law: spec.law, holds: false, counterexample, description: spec.fail, severity: spec.severity }
  );
}

/** Return the first pair whose operation result is not symmetric or commutative. */
function firstPairCounterexample(
  values: readonly TruthValue[],
  test: (a: TruthValue, b: TruthValue) => unknown
): unknown {
  for (const a of values) {
    for (const b of values) {
      const counterexample = test(a, b);
      if (counterexample !== undefined) return counterexample;
    }
  }
  return undefined;
}

/** Return the first triple whose operation result violates associativity. */
function firstTripleCounterexample(
  values: readonly TruthValue[],
  test: (a: TruthValue, b: TruthValue, c: TruthValue) => unknown
): unknown {
  for (const a of values) {
    for (const b of values) {
      for (const c of values) {
        const counterexample = test(a, b, c);
        if (counterexample !== undefined) return counterexample;
      }
    }
  }
  return undefined;
}

/** Law 1: Truth Algebra Laws */
export function verifyTruthAlgebraLaws(): LawResult[] {
  const results: LawResult[] = [];
  const baseValues: TruthValue[] = [Truth.TRUE, Truth.FALSE, Truth.NEUTRAL];
  const testValues: TruthValue[] = [
    ...baseValues,
    { f: 0.2, c: 0.5 },
    { f: 0.7, c: 0.9 },
    { f: 0.4, c: 0.6 },
  ];

  checkLaw(
    results,
    {
      law: 'negation_involution',
      pass: 'Double negation returns original truth value',
      fail: 'Double negation should return original truth',
      severity: 'critical',
    },
    () => {
      for (const t of [...baseValues, { f: 0.8, c: 0.9 }]) {
        const neg = Truth.negation(t);
        const negNeg = Truth.negation(neg);
        if (!Truth.equals(t, negNeg)) return { t, neg, negNeg };
      }
      return undefined;
    }
  );

  checkLaw(
    results,
    {
      law: 'conjunction_commutativity',
      pass: 'Conjunction is commutative',
      fail: 'Conjunction should be commutative',
      severity: 'critical',
    },
    () =>
      firstPairCounterexample(baseValues, (a, b) => {
        const ab = Truth.conjunction(a, b);
        const ba = Truth.conjunction(b, a);
        return Truth.equals(ab, ba) ? undefined : { a, b, ab, ba };
      })
  );

  checkLaw(
    results,
    {
      law: 'disjunction_commutativity',
      pass: 'Disjunction is commutative',
      fail: 'Disjunction should be commutative',
      severity: 'critical',
    },
    () =>
      firstPairCounterexample(baseValues, (a, b) => {
        const ab = Truth.disjunction(a, b);
        const ba = Truth.disjunction(b, a);
        return Truth.equals(ab, ba) ? undefined : { a, b, ab, ba };
      })
  );

  checkLaw(
    results,
    {
      law: 'conjunction_associativity',
      pass: 'Conjunction is associative',
      fail: 'Conjunction should be associative',
      severity: 'critical',
    },
    () =>
      firstTripleCounterexample(testValues, (a, b, c) => {
        const ab_c = Truth.conjunction(Truth.conjunction(a, b), c);
        const a_bc = Truth.conjunction(a, Truth.conjunction(b, c));
        return Truth.equals(ab_c, a_bc) ? undefined : { a, b, c, ab_c, a_bc };
      })
  );

  checkLaw(
    results,
    {
      law: 'disjunction_associativity',
      pass: 'Disjunction is associative',
      fail: 'Disjunction should be associative',
      severity: 'critical',
    },
    () =>
      firstTripleCounterexample(testValues, (a, b, c) => {
        const ab_c = Truth.disjunction(Truth.disjunction(a, b), c);
        const a_bc = Truth.disjunction(a, Truth.disjunction(b, c));
        return Truth.equals(ab_c, a_bc) ? undefined : { a, b, c, ab_c, a_bc };
      })
  );

  checkLaw(
    results,
    {
      law: 'de_morgan_conjunction',
      pass: 'De Morgan: negation of conjunction equals disjunction of negations',
      fail: 'De Morgan law: negation of conjunction equals disjunction of negations',
      severity: 'critical',
    },
    () =>
      firstPairCounterexample(testValues, (a, b) => {
        const left = Truth.negation(Truth.conjunction(a, b));
        const right = Truth.disjunction(Truth.negation(a), Truth.negation(b));
        return Truth.equals(left, right) ? undefined : { a, b, left, right };
      })
  );

  checkLaw(
    results,
    {
      law: 'de_morgan_disjunction',
      pass: 'De Morgan: negation of disjunction equals conjunction of negations',
      fail: 'De Morgan law: negation of disjunction equals conjunction of negations',
      severity: 'critical',
    },
    () =>
      firstPairCounterexample(testValues, (a, b) => {
        const left = Truth.negation(Truth.disjunction(a, b));
        const right = Truth.conjunction(Truth.negation(a), Truth.negation(b));
        return Truth.equals(left, right) ? undefined : { a, b, left, right };
      })
  );

  checkLaw(
    results,
    {
      law: 'absorption_conjunction',
      pass: 'Absorption: A & (A | B) = A',
      fail: 'Absorption: A & (A | B) = A',
      severity: 'major',
    },
    () =>
      firstPairCounterexample(testValues, (a, b) => {
        const left = Truth.conjunction(a, Truth.disjunction(a, b));
        return Truth.equals(left, a) ? undefined : { a, b, left };
      })
  );

  checkLaw(
    results,
    {
      law: 'absorption_disjunction',
      pass: 'Absorption: A | (A & B) = A',
      fail: 'Absorption: A | (A & B) = A',
      severity: 'major',
    },
    () =>
      firstPairCounterexample(testValues, (a, b) => {
        const left = Truth.disjunction(a, Truth.conjunction(a, b));
        return Truth.equals(left, a) ? undefined : { a, b, left };
      })
  );

  return results;
}
