import { type DiffResult } from './diff.js';
export interface DriftResult {
    passed: boolean;
    baselineRunId: string;
    currentRunId: string;
    eventDigestMatch: boolean;
    frameSimilarity: number;
    gateStateMatch: boolean;
    details: string[];
}
export declare const SKIPPED: (msg: string) => DriftResult;
export declare function findBaselineRun(currentRunId: string): Promise<string | null>;
export declare function calculateFrameSimilarity(diff: DiffResult): number;
export declare function buildDriftDetails(diff: DiffResult, frameSimilarity: number, gateStateMatch: boolean, eventDigestMatch: boolean): string[];
//# sourceMappingURL=drift-utils.d.ts.map