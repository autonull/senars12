import type { Flags } from '@senars/util/cli';
import { runDriftGate } from '../drift.js';
import { fail } from './helpers.js';

export async function cmdDrift(flags: Flags): Promise<number> {
  const runId = flags.positional.shift();
  if (!runId) return fail('Error: runId required');

  try {
    console.log(`Checking drift for run: ${runId}`);
    const result = await runDriftGate(runId);

    console.log(`\nDrift check: ${result.passed ? 'PASSED' : 'FAILED'}`);
    console.log(`Baseline run: ${result.baselineRunId}`);
    console.log(`Current run: ${result.currentRunId}`);
    console.log(`Event digest match: ${result.eventDigestMatch ? 'YES' : 'NO'}`);
    console.log(`Frame similarity: ${(result.frameSimilarity * 100).toFixed(1)}%`);
    console.log(`Gate state match: ${result.gateStateMatch ? 'YES' : 'NO'}`);
    if (result.details.length > 0) {
      console.log('\nDetails:');
      for (const detail of result.details) console.log(`  ${detail}`);
    }
    return result.passed ? 0 : 1;
  } catch (error) {
    return fail(`Error: ${error instanceof Error ? error.message : String(error)}`);
  }
}

export const driftCommand = {
  name: 'drift',
  description: 'Check for drift against baseline',
  usage: 'senars observe drift <runId>',
  execute: cmdDrift,
};