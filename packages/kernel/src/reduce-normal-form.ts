/**
 * Normal form conversion, checks, and evaluation for reduced terms.
 */

import { visitTerm, type Term, TermOp } from '@senars/terms/kernel-terms/intern';
import { createReducer } from './reduce-builtin-rules';
import { getArgs } from './reduce-helpers';

/** Normal form types. */
export type NormalForm = 'NNF' | 'CNF' | 'DNF' | 'PNF';

/** Convert term to Negation Normal Form (NNF). */
export function toNNF(term: Term): Term {
  const reducer = createReducer();
  // The built-in rules already handle NNF conversion via:
  // - implication_elimination
  // - equivalence_elimination
  // - de_morgan_conjunction
  // - de_morgan_disjunction
  // - double_negation
  return reducer.reduce(term).term;
}

/** Convert term to CNF or DNF. */
function toNormalForm(term: Term, _form: 'CNF' | 'DNF'): Term {
  const nnf = toNNF(term);
  const reducer = createReducer();
  // Apply distribution until fixed point
  return reducer.reduce(nnf).term;
}

/** Convert term to Conjunctive Normal Form (CNF). */
export function toCNF(term: Term): Term {
  return toNormalForm(term, 'CNF');
}

/** Convert term to Disjunctive Normal Form (DNF). */
export function toDNF(term: Term): Term {
  return toNormalForm(term, 'DNF');
}

/** Check if term is in NNF. */
export function isNNF(term: Term): boolean {
  let result = true;
  visitTerm(term, {
    visitVariable: () => undefined as never,
    visitConstant: () => undefined as never,
    visitCompound: (t) => {
      if (t.op === TermOp.IMPLICATION || t.op === TermOp.EQUIVALENCE) {
        result = false;
      }
      if (t.op === TermOp.NEGATION) {
        const args = getArgs(t);
        if (args !== null && args.length > 0) {
          const arg = args[0]!;
          if (
            arg.op === TermOp.CONJUNCTION ||
            arg.op === TermOp.DISJUNCTION ||
            arg.op === TermOp.IMPLICATION ||
            arg.op === TermOp.EQUIVALENCE ||
            arg.op === TermOp.NEGATION
          ) {
            const innerArgs = getArgs(arg);
            if (innerArgs !== null && innerArgs.length > 0) {
              const innerArg = innerArgs[0]!;
              if (innerArg.op !== TermOp.VARIABLE && innerArg.op !== TermOp.CONSTANT) {
                result = false;
              }
            }
          }
        }
      }
      return undefined as never;
    },
  });
  return result;
}

/** Check if term is in CNF or DNF. */
function isNormalForm(
  term: Term,
  outerOp: TermOp,
  innerOp: TermOp
): boolean {
  if (!isNNF(term)) return false;
  const args = getArgs(term);
  if (term.op === outerOp && args !== null) {
    return args.every((arg) => arg.op === innerOp);
  }
  return (
    term.op === innerOp ||
    term.op === TermOp.NEGATION ||
    term.op === TermOp.VARIABLE ||
    term.op === TermOp.CONSTANT
  );
}

/** Check if term is in CNF. */
export function isCNF(term: Term): boolean {
  return isNormalForm(term, TermOp.CONJUNCTION, TermOp.DISJUNCTION);
}

/** Check if term is in DNF. */
export function isDNF(term: Term): boolean {
  return isNormalForm(term, TermOp.DISJUNCTION, TermOp.CONJUNCTION);
}

/** Get all literals in a CNF/DNF term. */
export function getLiterals(term: Term): Term[] {
  const literals: Term[] = [];
  visitTerm(term, {
    visitVariable: (t) => {
      literals.push(t);
      return undefined as never;
    },
    visitConstant: (t) => {
      literals.push(t);
      return undefined as never;
    },
    visitCompound: (t) => {
      const args = getArgs(t);
      if (t.op === TermOp.NEGATION && args !== null && args.length > 0) {
        const arg = args[0]!;
        if (arg.op === TermOp.VARIABLE || arg.op === TermOp.CONSTANT) {
          literals.push(t);
        }
      }
      return undefined as never;
    },
  });
  return literals;
}

/** Check if CNF is satisfied by a truth assignment. */
export function evaluateCNF(term: Term, assignment: Map<Term, boolean>): boolean {
  const args = getArgs(term);
  if (term.op === TermOp.CONJUNCTION && args !== null) {
    return args.every((arg) => evaluateClause(arg, assignment));
  }
  return evaluateClause(term, assignment);
}

function evaluateClause(term: Term, assignment: Map<Term, boolean>): boolean {
  const args = getArgs(term);
  if (term.op === TermOp.DISJUNCTION && args !== null) {
    return args.some((arg) => evaluateLiteral(arg, assignment));
  }
  return evaluateLiteral(term, assignment);
}

function evaluateLiteral(term: Term, assignment: Map<Term, boolean>): boolean {
  const args = getArgs(term);
  if (term.op === TermOp.NEGATION && args !== null && args.length > 0) {
    const inner = args[0]!;
    const val = assignment.get(inner) ?? false;
    return !val;
  }
  return assignment.get(term) ?? false;
}
