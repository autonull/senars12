import { termInterner } from '../../../terms/kernel-terms/intern';
import { withArity } from './helpers';
import type { NALRule } from './types';

/** Meta-cognitive rules. */
export const META_RULES: NALRule[] = [
  // Introspection: derive knowledge about own derivations
  {
    id: 'introspection',
    name: 'Introspection',
    category: 'meta',
    arity: 1,
    premiseRoles: ['derivation'],
    truthOp: 'deduction',
    priority: 20,
    condition: withArity(1, ([p]) => p.stamp.derivation.length > 0),
    buildConclusion: withArity(1, ([p]) =>
      termInterner.constant(`derived_by_${p.stamp.derivation.join('_')}`)
    ),
  },
];
