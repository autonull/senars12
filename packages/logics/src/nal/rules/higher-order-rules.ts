import { isImplication, isInheritance, termArg, withArity } from './helpers';
import type { NALRule } from './types';

/** Higher-order rules (NAL-8). */
export const HIGHER_ORDER_RULES: NALRule[] = [
  // Higher-order deduction: (S1-->P1) ==> (S2-->P2), S1-->P1 => S2-->P2
  {
    id: 'higher_order_deduction',
    name: 'Higher-Order Deduction',
    category: 'deduction',
    arity: 2,
    premiseRoles: ['rule', 'fact'],
    truthOp: 'deduction',
    priority: 40,
    condition: withArity(
      2,
      ([rule, fact]) =>
        isImplication(rule.term) && isInheritance(fact.term) && termArg(rule.term, 0) === fact.term
    ),
    buildConclusion: withArity(2, ([rule]) => termArg(rule.term, 1)),
  },
];
