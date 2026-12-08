import { termInterner } from '../../../terms/kernel-terms/intern';
import { isPrediction, isSequential, termArg, withArity } from './helpers';
import type { NALRule } from './types';

/** Temporal rules (NAL-7). */
export const NAL_TEMPORAL_RULES: NALRule[] = [
  // Prediction: (A | B) => (A |> B)
  {
    id: 'prediction',
    name: 'Prediction',
    category: 'temporal',
    arity: 1,
    premiseRoles: ['premise'],
    truthOp: 'deduction',
    priority: 60,
    condition: withArity(1, ([p]) => isSequential(p.term)),
    buildConclusion: withArity(1, ([p]) =>
      termInterner.prediction(termArg(p.term, 0), termArg(p.term, 1))
    ),
  },

  // Postdiction: (A |> B) => (A | B)
  {
    id: 'postdiction',
    name: 'Postdiction',
    category: 'temporal',
    arity: 1,
    premiseRoles: ['premise'],
    truthOp: 'deduction',
    priority: 60,
    condition: withArity(1, ([p]) => isPrediction(p.term)),
    buildConclusion: withArity(1, ([p]) =>
      termInterner.sequential(termArg(p.term, 0), termArg(p.term, 1))
    ),
  },
];
