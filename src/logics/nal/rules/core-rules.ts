import { termInterner } from '../../../terms/kernel-terms/intern';
import { isInheritance, termArg, withArity } from './helpers';
import type { NALRule } from './types';

/** Core syllogistic rules (NAL-1 to NAL-4). */
export const CORE_RULES: NALRule[] = [
  // Deduction: S1-->P1, S2-->P2 | P1==S2 => S1-->P2
  {
    id: 'deduction',
    name: 'Deduction',
    category: 'deduction',
    arity: 2,
    premiseRoles: ['major', 'minor'],
    truthOp: 'deduction',
    priority: 100,
    condition: withArity(
      2,
      ([m, n]) =>
        isInheritance(m.term) && isInheritance(n.term) && termArg(m.term, 1) === termArg(n.term, 0)
    ),
    buildConclusion: withArity(2, ([m, n]) =>
      termInterner.inheritance(termArg(m.term, 0), termArg(n.term, 1))
    ),
  },

  // Induction: S1-->P, S2-->P => S1-->S2
  {
    id: 'induction',
    name: 'Induction',
    category: 'induction',
    arity: 2,
    premiseRoles: ['major', 'minor'],
    truthOp: 'induction',
    priority: 90,
    condition: withArity(
      2,
      ([m, n]) =>
        isInheritance(m.term) && isInheritance(n.term) && termArg(m.term, 1) === termArg(n.term, 1)
    ),
    buildConclusion: withArity(2, ([m, n]) =>
      termInterner.inheritance(termArg(m.term, 0), termArg(n.term, 0))
    ),
  },

  // Abduction: S-->P1, S-->P2 => P1-->P2
  {
    id: 'abduction',
    name: 'Abduction',
    category: 'abduction',
    arity: 2,
    premiseRoles: ['major', 'minor'],
    truthOp: 'abduction',
    priority: 80,
    condition: withArity(
      2,
      ([m, n]) =>
        isInheritance(m.term) && isInheritance(n.term) && termArg(m.term, 0) === termArg(n.term, 0)
    ),
    buildConclusion: withArity(2, ([m, n]) =>
      termInterner.inheritance(termArg(m.term, 1), termArg(n.term, 1))
    ),
  },

  // Revision: same term, different evidence
  {
    id: 'revision',
    name: 'Revision',
    category: 'revision',
    arity: 2,
    premiseRoles: ['belief1', 'belief2'],
    truthOp: 'revision',
    priority: 95,
    condition: withArity(2, ([a, b]) => a.term === b.term),
    buildConclusion: withArity(2, ([a]) => a.term),
  },
];
