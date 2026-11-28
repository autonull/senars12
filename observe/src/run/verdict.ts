import type { Verdict, CheckResult } from '../schema.js';
import type { ObserveProgram } from '../programs.js';
import { reviewBundle } from '../review.js';

export async function createVerdict(bundleDir: string, program: ObserveProgram, checks: CheckResult[], runId: string, runReview: boolean): Promise<Verdict> {
  return runReview ? reviewBundle(bundleDir, program, checks) : { runId, programId: program.name, overall: checks.some((c) => !c.passed) ? 'fail' : 'pass', perception: 'text', findings: [] };
}