/**
 * Shared NAL rule helpers — arity enforcement, operator guards, and argument access.
 */

import { SenarsError } from '../../../errors/senars-error';
import type { Premise } from '../../../kernel/step';
import { type Term, TermOp } from '../../../terms/kernel-terms/intern';
import { getArgs } from '../../../terms/kernel-terms/term-internal/compound';

/** Wrap a rule body to enforce premise arity. */
export function withArity<const N extends 1 | 2, R>(
  arity: N,
  fn: (premises: N extends 1 ? [Premise] : [Premise, Premise]) => R
): (premises: Premise[]) => R {
  return (premises) => {
    if (premises.length < arity) {
      throw new SenarsError(
        `Expected at least ${arity} premises, got ${premises.length}`,
        'VALIDATION_ERROR',
        { expected: arity, got: premises.length }
      );
    }
    return fn(premises as N extends 1 ? [Premise] : [Premise, Premise]);
  };
}

/** Guard on a term's operator. */
export const isOp =
  (op: TermOp) =>
  (term: Term): boolean =>
    term.op === op;

export const isInheritance = isOp(TermOp.INHERITANCE);
export const isSimilarity = isOp(TermOp.SIMILARITY);
export const isImplication = isOp(TermOp.IMPLICATION);
export const isSequential = isOp(TermOp.SEQUENTIAL);
export const isPrediction = isOp(TermOp.PREDICTION);
export const isVariable = isOp(TermOp.VARIABLE);

/** The n-th argument of a compound term, which must have at least `index + 1` args. */
export function termArg(term: Term, index: 0 | 1): Term {
  const args = getArgs(term);
  const required = index + 1;
  if (!args || args.length < required) {
    throw new SenarsError(
      `Expected compound term with at least ${required} arg${required > 1 ? 's' : ''}`,
      'VALIDATION_ERROR',
      { term: term.toString(), argCount: args?.length ?? 0 }
    );
  }
  return args[index]!;
}
