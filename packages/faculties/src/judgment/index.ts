/**
 * Judgment Cascade — System One judgment pipeline.
 *
 * A staged pipeline with hard floor:
 *   1. Symbolic veto (never learned)
 *   2. Evidence support — symbolic evidence from NAL/faculties
 *   3. LM rubric judge (async, cached)
 *   4. Learned logistic judge
 *   5. Calibration with drift demotion
 */

export * from './types';
export * from './config';
export { JudgmentCascade, createJudgmentCascade, judgmentCascade, judge } from './cascade';
export * from './calibration';
export * from './telemetry';
