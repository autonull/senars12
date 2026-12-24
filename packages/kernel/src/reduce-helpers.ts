/**
 * Term narrowing helpers shared by kernel reduction modules.
 */

import { SenarsError } from '@senars/errors/senars-error';
import type { CompoundTerm, ConstantTerm, Term } from '@senars/terms/kernel-terms/intern';
import { TermOp } from '@senars/terms/kernel-terms/intern';

/** Type guard for CompoundTerm. */
export function isCompound(term: Term): term is CompoundTerm {
  return term.op !== TermOp.VARIABLE && term.op !== TermOp.CONSTANT;
}

/** Type guard for ConstantTerm. */
export function isConstant(term: Term): term is ConstantTerm {
  return term.op === TermOp.CONSTANT;
}

/** Narrow term to CompoundTerm and return args. */
export function getArgs(term: Term): readonly Term[] | null {
  return isCompound(term) ? term.args : null;
}

/** Narrow term to CompoundTerm and return arity. */
export function getArity(term: Term): number | null {
  return isCompound(term) ? term.arity : null;
}

/** Get first arg of a compound term, asserting it exists. */
export function getFirstArg(term: Term): Term {
  const args = getArgs(term)!;
  return args[0] as Term;
}

/** Get second arg of a compound term, asserting it exists. */
export function getSecondArg(term: Term): Term {
  const args = getArgs(term)!;
  return args[1] as Term;
}

/** Get first two args of a binary compound term. */
export function getBinaryArgs(term: Term): { first: Term; second: Term } {
  const args = getArgs(term);
  if (!args || args.length < 2)
    throw new SenarsError('Expected binary operation', 'VALIDATION_ERROR', {
      term: term.toString(),
      argCount: args?.length ?? 0,
    });
  return { first: args[0] as Term, second: args[1] as Term };
}
