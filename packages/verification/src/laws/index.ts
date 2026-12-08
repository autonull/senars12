/**
 * Verification Laws — the formal laws that the NAL system must satisfy.
 *
 * These laws are the acceptance criteria for the verification system.
 * Every law is expressed as a testable property that can be checked
 * against derivation records.
 */

export { verifyBudgetConservation } from './budget-conservation';
export { verifyConversionSymmetry } from './conversion-symmetry';
export { verifyDeductionPreservesTruth } from './deduction-laws';
export { verifyDerivationDeterminism } from './derivation-determinism';
export { criticalLawsPass, summarizeLawResults, verifyAllLaws } from './entry';
export { verifyGateFailClosed } from './gate-fail-closed';
export { verifyInductionAbductionBounds } from './induction-abduction-bounds';
export { verifyNegationInvolution } from './negation-laws';
export { verifyRevisionAssociativity, verifyRevisionCommutativity } from './revision-laws';
export { verifyProjectionNoLaundering, type ProjectionRecord } from './projection-no-laundering';
export {
  verifyProjectionInverseRoundTrip,
  type InverseRoundTripRecord,
} from './projection-inverse-roundtrip';
export { verifyStampCausality } from './stamp-causality';
export { verifyTemporalConsistency } from './temporal-consistency';
export { verifyTermIdentity } from './term-identity';
export { verifyTruthAlgebraLaws } from './truth-algebra';
export type { LawResult } from './types';
