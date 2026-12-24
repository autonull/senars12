/**
 * Kernel truth verification — truth tables and algebra-law checks.
 */

import { SenarsError } from '@senars/errors/senars-error';
import { Truth } from './truth-core';

/** Independence status for chain operations. */
export type IndependenceStatus = 'independent' | 'dependent' | 'unknown';

/** The one epsilon-tolerant truth comparison. */
export function isTruthEqual(a: Truth, b: Truth, epsilon = 1e-3): boolean {
  return Math.abs(a.f - b.f) < epsilon && Math.abs(a.c - b.c) < epsilon;
}

/** Type for truth operations. */
export type TruthOp =
  | 'negation'
  | 'conversion'
  | 'analogy'
  | 'resemblance'
  | 'intersection'
  | 'union'
  | 'comparison'
  | 'contraposition'
  | 'subtract'
  | 'diff'
  | 'exemplification'
  | 'sameness'
  | 'deduction'
  | 'deductionWeak'
  | 'induction'
  | 'abduction'
  | 'detachment'
  | 'revision'
  | 'revisionWeak'
  | 'choice'
  | 'structuralDeduction'
  | 'structuralReduction'
  | 'damp'
  | 'reinforce'
  | 'contradict';

/** Get truth operation by name. */
export function getTruthOp(
  name: TruthOp
): (t1: Truth, t2?: Truth, ...args: unknown[]) => Truth | null | number {
  const op = Truth[name];
  if (typeof op !== 'function') {
    throw new SenarsError(`Unknown truth operation: ${name}`, 'VALIDATION_ERROR', {
      operation: name,
    });
  }
  return op as (t1: Truth, t2?: Truth, ...args: unknown[]) => Truth | null | number;
}

/** Truth table for binary operations (for verification). */
export interface TruthTableEntry {
  op: TruthOp;
  t1: Truth;
  t2: Truth;
  result: Truth | null;
}

/** Generate truth table for an operation. */
export function generateTruthTable(op: TruthOp, steps = 5): TruthTableEntry[] {
  const entries: TruthTableEntry[] = [];
  const values = [
    Truth.TRUE,
    Truth.FALSE,
    Truth.NEUTRAL,
    { f: 0.8, c: 0.9 },
    { f: 0.2, c: 0.9 },
    { f: 0.5, c: 0.5 },
    { f: 0.9, c: 0.5 },
  ];

  for (const t1 of values) {
    for (const t2 of values) {
      let result: Truth | null = null;
      switch (op) {
        case 'analogy':
          result = Truth.analogy(t1, t2);
          break;
        case 'resemblance':
          result = Truth.resemblance(t1, t2);
          break;
        case 'intersection':
          result = Truth.intersection(t1, t2);
          break;
        case 'union':
          result = Truth.union(t1, t2);
          break;
        case 'comparison':
          result = Truth.comparison(t1, t2);
          break;
        case 'contraposition':
          result = Truth.contraposition(t1, t2);
          break;
        case 'subtract':
          result = Truth.subtract(t1, t2);
          break;
        case 'diff':
          result = Truth.diff(t1, t2);
          break;
        case 'exemplification':
          result = Truth.exemplification(t1, t2);
          break;
        case 'sameness':
          result = Truth.sameness(t1, t2);
          break;
        case 'deduction':
          result = Truth.deduction(t1, t2);
          break;
        case 'deductionWeak':
          result = Truth.deductionWeak(t1, t2);
          break;
        case 'induction':
          result = Truth.induction(t1, t2);
          break;
        case 'abduction':
          result = Truth.abduction(t1, t2);
          break;
        case 'detachment':
          result = Truth.detachment(t1, t2);
          break;
        case 'revision':
          result = Truth.revision(t1, t2);
          break;
        case 'revisionWeak':
          result = Truth.revisionWeak(t1, t2);
          break;
        case 'choice':
          result = Truth.choice(t1, t2);
          break;
      }
      entries.push({ op, t1, t2, result });
    }
  }

  return entries;
}

/** Verify truth algebra laws. */
export function verifyTruthLaws(): { law: string; holds: boolean; counterexample?: unknown }[] {
  const results: { law: string; holds: boolean; counterexample?: unknown }[] = [];

  // Commutativity of revision
  let holds = true;
  for (const t1 of [Truth.TRUE, Truth.FALSE, Truth.NEUTRAL, { f: 0.8, c: 0.9 }]) {
    for (const t2 of [Truth.TRUE, Truth.FALSE, Truth.NEUTRAL, { f: 0.3, c: 0.7 }]) {
      const r1 = Truth.revision(t1, t2);
      const r2 = Truth.revision(t2, t1);
      if (!Truth.equals(r1, r2)) {
        holds = false;
        results.push({
          law: 'revision_commutativity',
          holds: false,
          counterexample: { t1, t2, r1, r2 },
        });
        break;
      }
    }
  }
  if (holds) results.push({ law: 'revision_commutativity', holds: true });

  // Associativity of revision
  holds = true;
  for (const t1 of [Truth.TRUE, Truth.FALSE, Truth.NEUTRAL, { f: 0.8, c: 0.9 }]) {
    for (const t2 of [Truth.TRUE, Truth.FALSE, Truth.NEUTRAL, { f: 0.3, c: 0.7 }]) {
      for (const t3 of [Truth.TRUE, Truth.FALSE, Truth.NEUTRAL, { f: 0.5, c: 0.5 }]) {
        const r1 = Truth.revision(Truth.revision(t1, t2), t3);
        const r2 = Truth.revision(t1, Truth.revision(t2, t3));
        if (!Truth.equals(r1, r2)) {
          holds = false;
          results.push({
            law: 'revision_associativity',
            holds: false,
            counterexample: { t1, t2, t3, r1, r2 },
          });
          break;
        }
      }
    }
  }
  if (holds) results.push({ law: 'revision_associativity', holds: true });

  // Negation involution
  holds = true;
  for (const t of [
    Truth.TRUE,
    Truth.FALSE,
    Truth.NEUTRAL,
    { f: 0.8, c: 0.9 },
    { f: 0.3, c: 0.7 },
  ]) {
    const neg = Truth.negation(t);
    const negNeg = Truth.negation(neg);
    if (!Truth.equals(t, negNeg)) {
      holds = false;
      results.push({
        law: 'negation_involution',
        holds: false,
        counterexample: { t, neg, negNeg },
      });
      break;
    }
  }
  if (holds) results.push({ law: 'negation_involution', holds: true });

  // Conversion idempotence at boundaries
  holds = true;
  for (const t of [Truth.TRUE, Truth.FALSE]) {
    const conv = Truth.conversion(t);
    const convConv = Truth.conversion(conv);
    if (!Truth.equals(conv, convConv)) {
      holds = false;
      results.push({
        law: 'conversion_idempotence',
        holds: false,
        counterexample: { t, conv, convConv },
      });
      break;
    }
  }
  if (holds) results.push({ law: 'conversion_idempotence', holds: true });

  // Deduction preserves truth
  holds = true;
  const r = Truth.deduction(Truth.TRUE, Truth.TRUE);
  if (!Truth.equals(r, Truth.TRUE)) {
    holds = false;
    results.push({ law: 'deduction_preserves_true', holds: false, counterexample: { r } });
  }
  if (holds) results.push({ law: 'deduction_preserves_true', holds: true });

  return results;
}
