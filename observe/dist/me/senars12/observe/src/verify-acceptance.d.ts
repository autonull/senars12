import type { RepairTask, Verdict, CheckResult } from './schema.js';
export interface VerifyResult {
    accepted: boolean;
    runId: string;
    criteria: {
        resolve: Record<string, boolean>;
        noNewFindings: boolean;
        checksPass: boolean;
        durationOk: boolean;
    };
    details: string[];
    newVerdict?: Verdict;
    newChecks?: CheckResult[];
    firstDivergentMark?: string;
}
export declare function checkGraderGuard(task: RepairTask, worktreePath: string): Promise<{
    passed: boolean;
    reason: string;
}>;
export declare function evaluateAcceptance(task: RepairTask, verdict: Verdict, checks: CheckResult[]): VerifyResult['criteria'];
export declare function buildDetails(criteria: VerifyResult['criteria'], task: RepairTask, verdict: Verdict): string[];
export declare function rejected(reason: string): VerifyResult;
//# sourceMappingURL=verify-acceptance.d.ts.map