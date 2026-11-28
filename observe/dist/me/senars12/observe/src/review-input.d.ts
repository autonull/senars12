import type { ObserveProgram } from './programs.js';
import type { CheckResult } from './schema.js';
export interface ReviewInput {
    narrative: string;
    rubricClaims: string[];
    transcript: string;
    eventSummary: string;
    keyframes: string[];
}
declare const DEFAULT_REVIEWER_PROMPT = "You are reviewing a SeNARS cognitive run for anomalies. Analyze the provided transcript, event summary, and keyframes.\n\nEVENTS OUTRANK NARRATION. If the event log contradicts the narrative, trust the events.\n\nReport findings with:\n- kind: one of [wrong-output, loop, stalled, broken-ui, narration-divergence, unmet-expectation]\n- severity: one of [info, warn, fail, uncertain]\n- claim: concise description\n- evidence: array of {type: \"frame\"|\"cast\"|\"event\"|\"mark\", id, timestamp, description}\n- markId: the mark ID this finding relates to\n- expectationId: the success criterion ID (if applicable)\n- repairHint: minimal hypothesis for repair (one sentence)\n\nReturn JSON array of findings. Empty array if none. Uncertain is allowed.";
export declare function buildReviewInput(program: ObserveProgram, events: any[], marks: any[], frameHashes: any[], checks: CheckResult[]): ReviewInput;
export { DEFAULT_REVIEWER_PROMPT };
//# sourceMappingURL=review-input.d.ts.map