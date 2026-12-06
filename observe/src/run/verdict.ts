import { createHash } from 'crypto';
import type { ObserveProgram } from '../programs.js';
import { reviewBundle } from '../review.js';
import type { CheckResult, Verdict } from '../schema.js';

export async function createVerdict(
  bundleDir: string,
  program: ObserveProgram,
  checks: CheckResult[],
  runId: string,
  runReview: boolean
): Promise<Verdict> {
  const verdict: Verdict = runReview
    ? await reviewBundle(bundleDir, program, checks)
    : {
        runId,
        programId: program.name,
        overall: checks.some((c) => !c.passed) ? 'fail' : 'pass',
        perception: 'text',
        findings: [],
      };
  // Add content hash for integrity verification
  const content = JSON.stringify(verdict, Object.keys(verdict).sort());
  verdict.contentHash = createHash('sha256').update(content).digest('hex');
  return verdict;
}
