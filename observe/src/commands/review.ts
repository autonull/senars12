import type { Flags } from '@senars/util/cli';
import { findBundle, readBundle } from '../bundle.js';
import { runChecks } from '../checks.js';
import { getObserveProgram } from '../programs.js';
import { reviewBundle } from '../review.js';
import { fail, requireBundle } from './helpers.js';

async function cmdReview(flags: Flags): Promise<number> {
  const runId = flags.positional.shift();
  if (!runId) return fail('Error: runId required');

  try {
    const bundleDir = requireBundle(runId, flags);
    const data = await readBundle(bundleDir);
    const program = data.program || (await getObserveProgram('contradictory_sensors', 'review'));
    const checks = await runChecks(bundleDir, program);
    const verdict = await reviewBundle(bundleDir, program, checks);

    console.log(`Run: ${runId}`);
    console.log(`Verdict: ${verdict.overall.toUpperCase()}`);
    console.log(`Findings: ${verdict.findings.length}`);
    for (const finding of verdict.findings)
      console.log(`  [${finding.severity}] ${finding.kind}: ${finding.claim}`);
    return verdict.overall === 'pass' ? 0 : 1;
  } catch (error) {
    return fail(`Error: ${error instanceof Error ? error.message : String(error)}`);
  }
}

export const reviewCommand = {
  name: 'review',
  description: 'Review a run bundle',
  usage: 'senars observe review <runId>',
  execute: cmdReview,
};
