/**
 * NAL Logic — Non-Axiomatic Logic implementation of the Logic port.
 *
 * Implements the Logic<Term> interface for NAL terms with temporal extension.
 */

import { SenarsError } from '@senars/errors/senars-error';
import { createDerivedStamp, createRootStamp, type Stamp } from '@senars/kernel/stamp';
import { type Term, TermOp, termInterner } from '@senars/terms/kernel-terms/intern';
import { Truth, type TruthValue } from '@senars/kernel/truth';
import type {
  ConclusionAST,
  ConditionAST,
  Logic,
  Premise,
  RuleAST,
  StepResult,
  TermRef,
} from '../port';
import { NALInterpreter, evalCondition, evalTermRef } from './interpreter';
import { NAL_RULES_AST, type NALPremise, type NALStepResult, type NALTerm } from './rules-ast';

/** Create NAL premise from term and truth. */
function createPremise(term: NALTerm, truth: TruthValue, stamp: Stamp, role?: string): NALPremise {
  return { term, truth, stamp, role };
}

/** Check if two NAL terms contradict. */
function nalContradicts(a: NALTerm, b: NALTerm): boolean {
  // Contradiction if one is negation of the other
  if (a.op === TermOp.NEGATION && a.args[0] === b) return true;
  if (b.op === TermOp.NEGATION && b.args[0] === a) return true;
  return false;
}

/** NAL Logic implementation. */
export const NAL_LOGIC: Logic<Term> = {
  id: 'nal',
  version: '1.0.0',
  contradicts: nalContradicts,
  policy: 'coexist',
  rules: NAL_RULES_AST,
} as const;

/** Extended NAL logic with full inference capability. */
export interface NALLogicExtended extends Logic<Term> {
  /** Apply a single inference step. */
  step(premises: NALPremise[], ruleId: string): NALStepResult | null;

  /** Run forward inference from premises. */
  forwardChain(premises: NALPremise[], maxSteps: number): NALStepResult[];

  /** Check if a term is derivable from premises. */
  isDerivable(premises: NALPremise[], goal: NALTerm, maxDepth: number): boolean;
}

/** Create extended NAL logic with interpreter. */
export function createExtendedNALLogic(): NALLogicExtended {
  const interpreter = new NALInterpreter();

  return {
    ...NAL_LOGIC,
    step(premises: NALPremise[], ruleId: string): NALStepResult | null {
      const rule = NAL_RULES_AST.find((r) => r.id === ruleId);
      if (!rule) return null;

      // Check condition
      const ctx = {
        premises,
        stamp: createRootStamp({ ruleId }),
        ruleId,
      };

      if (!evalCondition(rule.condition, ctx)) {
        return null;
      }

      // Build conclusion term
      const conclusion = evalTermRef(rule.conclusion, ctx);
      if (!conclusion) return null;

      // Compute truth using truth function
      const truth = computeTruth(rule.truthFn, premises);

      // Create stamp
      const newStamp = createDerivedStamp(
        premises.map((p) => p.stamp),
        ruleId
      );

      return {
        conclusion,
        truth,
        stamp: newStamp,
        ruleId,
        ruleCategory: rule.category,
        premises,
        truthFn: rule.truthFn,
      };
    },

    forwardChain(premises: NALPremise[], maxSteps: number): NALStepResult[] {
      const results: NALStepResult[] = [];
      const currentPremises = [...premises];
      let steps = 0;

      while (steps < maxSteps) {
        let newResult: NALStepResult | null = null;

        for (const rule of NAL_RULES_AST) {
          if (rule.arity === 1) {
            for (const p of currentPremises) {
              newResult = this.step([p], rule.id);
              if (newResult) break;
            }
          } else if (rule.arity === 2) {
            for (let i = 0; i < currentPremises.length; i++) {
              for (let j = i + 1; j < currentPremises.length; j++) {
                const r = this.step([currentPremises[i]!, currentPremises[j]!], rule.id);
                if (r) {
                  newResult = r;
                  break;
                }
              }
              if (newResult) break;
            }
          }
          if (newResult) break;
        }

        if (!newResult) break;

        results.push(newResult);
        currentPremises.push(createPremise(newResult.conclusion, newResult.truth, newResult.stamp));
        steps++;
      }

      return results;
    },

    isDerivable(premises: NALPremise[], goal: NALTerm, maxDepth: number): boolean {
      // Simplified: check if goal matches any premise or can be derived in one step
      for (const p of premises) {
        if (p.term.toString() === goal.toString()) return true;
      }
      if (maxDepth <= 0) return false;

      for (const rule of NAL_RULES_AST) {
        if (rule.arity === 1) {
          for (const p of premises) {
            const result = this.step([p], rule.id);
            if (result && result.conclusion.toString() === goal.toString()) return true;
            if (
              result &&
              this.isDerivable(
                [createPremise(result.conclusion, result.truth, result.stamp)],
                goal,
                maxDepth - 1
              )
            ) {
              return true;
            }
          }
        }
      }
      return false;
    },
  };
}

/** Binary truth operations keyed by name. */
const TRUTH_FN_BINARY: ReadonlyMap<
  string,
  (t1: TruthValue, t2: TruthValue) => TruthValue
> = new Map([
  ['deduction', Truth.deduction],
  ['induction', Truth.induction],
  ['abduction', Truth.abduction],
  ['revision', Truth.revision],
  ['analogy', Truth.analogy],
  ['resemblance', Truth.resemblance],
]);

/** Unary truth operations keyed by name. */
const TRUTH_FN_UNARY: ReadonlyMap<string, (t: TruthValue) => TruthValue> = new Map([
  ['negation', Truth.negation],
  ['conversion', Truth.conversion],
  ['structuralDeduction', Truth.structuralDeduction],
]);

/** Compute truth value using NAL truth functions. */
function computeTruth(truthFn: string, premises: NALPremise[]): TruthValue {
  const unary = TRUTH_FN_UNARY.get(truthFn);
  if (unary) {
    if (premises.length < 1) return Truth.NEUTRAL;
    return unary(premises[0]!.truth);
  }

  const binary = TRUTH_FN_BINARY.get(truthFn);
  if (binary) {
    if (premises.length < 2) return Truth.NEUTRAL;
    return binary(premises[0]!.truth, premises[1]!.truth);
  }

  return Truth.NEUTRAL;
}
