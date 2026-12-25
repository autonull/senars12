import type { DerivationRecord } from '../record';
import { checkTruthBounds } from './bounds';
import type { LawResult } from './types';

/** Law 6: Deduction Preserves Truth */
export function verifyDeductionPreservesTruth(records: DerivationRecord[]): LawResult {
  const { holds, counterexample } = checkTruthBounds(records, ['deduction']);
  return {
    law: 'deduction_preserves_truth',
    holds,
    counterexample,
    description: 'Deduction conclusion truth should be bounded by premise truths',
    severity: 'critical',
  };
}
