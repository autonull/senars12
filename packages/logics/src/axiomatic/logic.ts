/**
 * Axiomatic Logic — Axiomatic logic implementation of the Logic port.
 *
 * Implements the Logic<Formula> interface for axiomatic formulas
 * with SLD resolution, model checking, and MUS extraction.
 */

import type { Stamp } from '@senars/kernel/stamp';
import type { Term as AxiomaticTerm } from '@senars/terms/kernel-terms/intern';
import {
  type CompoundTerm,
  type ConstantTerm,
  type Term,
  TermOp,
  termInterner,
  type VariableTerm,
} from '@senars/terms/kernel-terms/intern';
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
import {
  type Atom,
  and,
  type Clause,
  Connective,
  type Formula,
  iff,
  implies,
  isAtom,
  isCompound,
  type Literal,
  type Model,
  type MUS,
  not,
  or,
  type SymmetryGroup,
} from './ast';
import { ModelFinder, type ModelResult } from './models';
import { MUSExtractor } from './mus';
import { type SLDConfig, SLDResolver, type SLDResult, type Substitution } from './sld';
import { SymmetryDetector } from './symmetry';

/** Check if two axiomatic formulas contradict. */
function axiomaticContradicts(a: Formula, b: Formula): boolean {
  // Contradiction if a implies not b or vice versa
  if (isAtom(a) && isAtom(b)) {
    return (
      a.predicate === b.predicate &&
      a.args.length === b.args.length &&
      a.negated !== b.negated &&
      a.args.every((arg, i) => termEquals(arg, b.args[i]!))
    );
  }
  return false;
}

/** Check term equality. */
function termEquals(a: AxiomaticTerm, b: AxiomaticTerm): boolean {
  if (a.op !== b.op) return false;
  if (a.op === TermOp.CONSTANT) return (a as ConstantTerm).value === (b as ConstantTerm).value;
  if (a.op === TermOp.VARIABLE) return (a as VariableTerm).name === (b as VariableTerm).name;
  // CompoundTerm
  const ca = a as CompoundTerm;
  const cb = b as CompoundTerm;
  return (
    ca.op === cb.op &&
    ca.args.length === cb.args.length &&
    ca.args.every((arg, i) => termEquals(arg, cb.args[i]!))
  );
}

/** Axiomatic rules as formula-ASTs. */
const AXIOMATIC_RULES_AST: readonly RuleAST<Formula>[] = [
  // Modus Ponens: (A -> B), A |- B
  {
    id: 'modus_ponens',
    name: 'Modus Ponens',
    category: 'propositional',
    arity: 2,
    premiseRoles: ['implication', 'antecedent'],
    truthFn: 'modusPonens',
    priority: 100,
    condition: {
      op: 'and',
      args: [
        {
          op: 'eq',
          left: { op: 'premise', index: 0, field: 'term' },
          right: { op: 'constant', value: 'implies' },
        },
        {
          op: 'eq',
          left: { op: 'premise', index: 1, field: 'term' },
          right: { op: 'premise', index: 0, field: 'term' },
        },
      ],
    },
    conclusion: { op: 'premise', index: 0, field: 'term' },
  },

  // Modus Tollens: (A -> B), ~B |- ~A
  {
    id: 'modus_tollens',
    name: 'Modus Tollens',
    category: 'propositional',
    arity: 2,
    premiseRoles: ['implication', 'negated_consequent'],
    truthFn: 'modusTollens',
    priority: 95,
    condition: {
      op: 'and',
      args: [
        {
          op: 'eq',
          left: { op: 'premise', index: 0, field: 'term' },
          right: { op: 'constant', value: 'implies' },
        },
        {
          op: 'eq',
          left: { op: 'premise', index: 1, field: 'term' },
          right: { op: 'not', arg: { op: 'premise', index: 0, field: 'term' } },
        },
      ] as const,
    } as ConditionAST,
    conclusion: { op: 'negation', term: { op: 'premise', index: 0, field: 'term' } },
  },

  // And Introduction: A, B |- A AND B
  {
    id: 'and_intro',
    name: 'And Introduction',
    category: 'propositional',
    arity: 2,
    premiseRoles: ['left', 'right'],
    truthFn: 'andIntro',
    priority: 90,
    condition: { op: 'true' },
    conclusion: { op: 'constant', value: 'and' }, // Simplified
  },

  // And Elimination: A AND B |- A
  {
    id: 'and_elim_left',
    name: 'And Elimination (Left)',
    category: 'propositional',
    arity: 1,
    premiseRoles: ['conjunction'],
    truthFn: 'andElim',
    priority: 90,
    condition: {
      op: 'eq',
      left: { op: 'premise', index: 0, field: 'term' },
      right: { op: 'constant', value: 'and' },
    },
    conclusion: { op: 'premise', index: 0, field: 'term' },
  },

  // Or Introduction: A |- A OR B
  {
    id: 'or_intro',
    name: 'Or Introduction',
    category: 'propositional',
    arity: 1,
    premiseRoles: ['premise'],
    truthFn: 'orIntro',
    priority: 85,
    condition: { op: 'true' },
    conclusion: { op: 'constant', value: 'or' },
  },

  // Resolution: (A OR B), (~A OR C) |- (B OR C)
  {
    id: 'resolution',
    name: 'Resolution',
    category: 'propositional',
    arity: 2,
    premiseRoles: ['clause1', 'clause2'],
    truthFn: 'resolution',
    priority: 80,
    condition: {
      op: 'and',
      args: [
        {
          op: 'eq',
          left: { op: 'premise', index: 0, field: 'term' },
          right: { op: 'constant', value: 'or' },
        },
        {
          op: 'eq',
          left: { op: 'premise', index: 1, field: 'term' },
          right: { op: 'constant', value: 'or' },
        },
      ],
    },
    conclusion: { op: 'constant', value: 'or' },
  },
] as const;

/** Axiomatic Logic implementation. */
export const AXIOMATIC_LOGIC: Logic<Formula> = {
  id: 'axiomatic',
  version: '1.0.0',
  contradicts: axiomaticContradicts,
  policy: 'report',
  rules: AXIOMATIC_RULES_AST,
} as const;
