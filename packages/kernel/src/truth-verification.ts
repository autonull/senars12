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

/** Binary truth operations keyed by name — one lookup, used instead of a switch. */
const TRUTH_TABLE_OPS: ReadonlyMap<
  TruthOp,
  (t1: Truth, t2: Truth) => Truth | null
> = new Map([
  ['analogy', Truth.analogy],
  ['resemblance', Truth.resemblance],
  ['intersection', Truth.intersection],
  ['union', Truth.union],
  ['comparison', Truth.comparison],
  ['contraposition', Truth.contraposition],
  ['subtract', Truth.subtract],
  ['diff', Truth.diff],
  ['exemplification', Truth.exemplification],
  ['sameness', Truth.sameness],
  ['deduction', Truth.deduction],
  ['deductionWeak', Truth.deductionWeak],
  ['induction', Truth.induction],
  ['abduction', Truth.abduction],
  ['detachment', Truth.detachment],
  ['revision', Truth.revision],
  ['revisionWeak', Truth.revisionWeak],
  ['choice', Truth.choice],
]);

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

  const run = TRUTH_TABLE_OPS.get(op);
  if (!run) {
    throw new SenarsError(`Unknown truth operation: ${op}`, 'VALIDATION_ERROR', {
      operation: op,
    });
  }

  for (const t1 of values) {
    for (const t2 of values) {
      entries.push({ op, t1, t2, result: run(t1, t2) });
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
