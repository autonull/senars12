import { termInterner } from '../../../terms/kernel-terms/intern';
import { isInheritance, termArg, withArity } from './helpers';
import type { NALRule } from './types';

/** Comparison and analogy rules (NAL-5). */
export const COMPARISON_RULES: NALRule[] = [
  // Comparison: S1-->P1, S2-->P2 => (S1*S2)-->(P1*P2)
  {
    id: 'comparison',
    name: 'Comparison',
    category: 'comparison',
    arity: 2,
    premiseRoles: ['major', 'minor'],
    truthOp: 'analogy',
    priority: 70,
    condition: withArity(2, ([m, n]) => isInheritance(m.term) && isInheritance(n.term)),
    buildConclusion: withArity(2, ([m, n]) =>
      termInterner.inheritance(
        termInterner.product(termArg(m.term, 0), termArg(n.term, 0)),
        termInterner.product(termArg(m.term, 1), termArg(n.term, 1))
      )
    ),
  },

  // Analogy: S1-->P1, S2-->P2 => (S1*S2)<->(P1*P2)
  {
    id: 'analogy',
    name: 'Analogy',
    category: 'analogy',
    arity: 2,
    premiseRoles: ['major', 'minor'],
    truthOp: 'analogy',
    priority: 65,
    condition: withArity(2, ([m, n]) => isInheritance(m.term) && isInheritance(n.term)),
    buildConclusion: withArity(2, ([m, n]) =>
      termInterner.similarity(
        termInterner.product(termArg(m.term, 0), termArg(n.term, 0)),
        termInterner.product(termArg(m.term, 1), termArg(n.term, 1))
      )
    ),
  },

  // Resemblance: S1-->P, S2-->P => S1<->S2
  {
    id: 'resemblance',
    name: 'Resemblance',
    category: 'resemblance',
    arity: 2,
    premiseRoles: ['major', 'minor'],
    truthOp: 'resemblance',
    priority: 75,
    condition: withArity(
      2,
      ([m, n]) =>
        isInheritance(m.term) && isInheritance(n.term) && termArg(m.term, 1) === termArg(n.term, 1)
    ),
    buildConclusion: withArity(2, ([m, n]) =>
      termInterner.similarity(termArg(m.term, 0), termArg(n.term, 0))
    ),
  },
];
