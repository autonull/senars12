import { TermOp, termInterner } from '../../../terms/kernel-terms/intern';
import { isInheritance, isSimilarity, termArg, withArity } from './helpers';
import type { NALRule } from './types';

/** Structural rules (NAL-6). */
export const STRUCTURAL_RULES: NALRule[] = [
  // Negation: ~A
  {
    id: 'negation',
    name: 'Negation',
    category: 'structural',
    arity: 1,
    premiseRoles: ['premise'],
    truthOp: 'negation',
    priority: 50,
    condition: withArity(1, () => true),
    buildConclusion: withArity(1, ([p]) => termInterner.negation(p.term)),
  },

  // Conversion (inheritance): S-->P => P-->S
  {
    id: 'conversion_inheritance',
    name: 'Conversion (Inheritance)',
    category: 'structural',
    arity: 1,
    premiseRoles: ['premise'],
    truthOp: 'conversion',
    priority: 55,
    condition: withArity(1, ([p]) => isInheritance(p.term)),
    buildConclusion: withArity(1, ([p]) =>
      termInterner.inheritance(termArg(p.term, 1), termArg(p.term, 0))
    ),
  },

  // Conversion (similarity): S<->P => P<->S
  {
    id: 'conversion_similarity',
    name: 'Conversion (Similarity)',
    category: 'structural',
    arity: 1,
    premiseRoles: ['premise'],
    truthOp: 'conversion',
    priority: 55,
    condition: withArity(1, ([p]) => isSimilarity(p.term)),
    buildConclusion: withArity(1, ([p]) =>
      termInterner.similarity(termArg(p.term, 1), termArg(p.term, 0))
    ),
  },

  // Structural deduction: A ==> B => A ==> B (weaken)
  {
    id: 'structural_deduction',
    name: 'Structural Deduction',
    category: 'structural',
    arity: 1,
    premiseRoles: ['premise'],
    truthOp: 'structuralDeduction',
    priority: 45,
    condition: withArity(1, ([p]) => p.term.op === TermOp.IMPLICATION),
    buildConclusion: withArity(1, ([p]) => p.term),
  },
];
