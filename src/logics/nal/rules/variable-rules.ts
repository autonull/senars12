import { termInterner } from '../../../terms/kernel-terms/intern';
import { isVariable, withArity } from './helpers';
import type { NALRule } from './types';

/** Variable rules (NAL-9). */
export const VARIABLE_RULES: NALRule[] = [
  // Variable introduction: A => $x (where $x unifies with A)
  {
    id: 'variable_introduction',
    name: 'Variable Introduction',
    category: 'meta',
    arity: 1,
    premiseRoles: ['premise'],
    truthOp: 'deduction',
    priority: 30,
    condition: withArity(1, ([p]) => !isVariable(p.term)),
    buildConclusion: withArity(1, () => termInterner.variable('$x')),
  },
];
