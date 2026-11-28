import type { Verdict, CheckResult, Mark } from './schema.js';
import type { ObserveProgram } from './programs.js';
export interface TourStep {
    markId: string;
    label: string;
    timestamp: number;
    narrative: string;
    evidence: string[];
    frameHash?: string;
}
export interface GeneratedTour {
    runId: string;
    programName: string;
    generatedAt: string;
    steps: TourStep[];
    summary: string;
}
export declare function buildTourSteps(marks: Mark[], verdict: Verdict, checks: CheckResult[], frames: Array<{
    hash: string;
    timestamp: number;
    markId: string;
}>, program: ObserveProgram): TourStep[];
export declare function buildTourSummary(verdict: Verdict, checks: CheckResult[], stepCount: number): string;
export declare function renderTourMarkdown(tour: GeneratedTour): string;
//# sourceMappingURL=tour-builders.d.ts.map