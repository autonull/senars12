import type { DerivationRecord } from '../record';
import { checkTruthBounds } from './bounds';
import type { LawResult } from './types';

/** Law 7: Induction/Abduction Bounds */
export function verifyInductionAbductionBounds(records: DerivationRecord[]): LawResult {
  const { holds, counterexample } = checkTruthBounds(records, ['induction', 'abduction']);
  return {
    law: 'induction_abduction_bounds',
    holds,
    counterexample,
    description: 'Induction and abduction conclusions should be bounded by premises',
    severity: 'critical',
  };
}
