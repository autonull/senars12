import { Truth } from '@senars/kernel/truth';
import { type Term, TermOp } from '@senars/terms/kernel-terms/intern';
import type { DerivationRecord } from '../record';
import type { LawResult } from './types';

function getArgs(term: Term): readonly Term[] {
  return term.op !== TermOp.VARIABLE && term.op !== TermOp.CONSTANT ? term.args : [];
}

function getSubject(term: Term): Term {
  const args = getArgs(term);
  if (args.length < 1) throw new Error('Expected compound term with at least 1 arg');
  return args[0]!;
}

function getPredicate(term: Term): Term {
  const args = getArgs(term);
  if (args.length < 2) throw new Error('Expected compound term with at least 2 args');
  return args[1]!;
}

const CONVERSION_OPERATORS: Readonly<Record<string, TermOp>> = {
  conversion_inheritance: TermOp.INHERITANCE,
  conversion_similarity: TermOp.SIMILARITY,
};

/** Law 8: Conversion Symmetry */
export function verifyConversionSymmetry(records: DerivationRecord[]): LawResult {
  let holds = true;
  let counterexample: unknown;

  for (const record of records) {
    for (const step of record.steps) {
      const operator = CONVERSION_OPERATORS[step.ruleId];
      if (!operator) continue;

      const premise = step.premises[0];
      if (!premise) {
        holds = false;
        counterexample = { step: step.id, error: 'No premise' };
        break;
      }

      const conclusion = step.conclusion;
      const typesMatch = premise.term.op === operator && conclusion.op === operator;
      const swapped =
        getSubject(conclusion) === getPredicate(premise.term) &&
        getPredicate(conclusion) === getSubject(premise.term);
      if (!typesMatch || !swapped) {
        holds = false;
        counterexample = { step: step.id, premise: premise.term, conclusion };
        break;
      }

      if (!Truth.equals(premise.truth, step.truth)) {
        holds = false;
        counterexample = {
          step: step.id,
          premiseTruth: premise.truth,
          conclusionTruth: step.truth,
        };
        break;
      }
    }
    if (!holds) break;
  }

  return {
    law: 'conversion_symmetry',
    holds,
    counterexample,
    description: 'Conversion should swap subject/predicate and preserve truth',
    severity: 'critical',
  };
}
