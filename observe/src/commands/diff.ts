import type { Flags } from '@senars/util/cli';
import { diffRuns } from '../diff.js';
import { fail } from './helpers.js';

export async function cmdDiff(flags: Flags): Promise<number> {
  const runA = flags.positional.shift();
  const runB = flags.positional.shift();
  if (!runA || !runB) return fail('Error: runA and runB required');

  try {
    console.log(`Diffing runs: ${runA} vs ${runB}`);
    const diff = await diffRuns(runA, runB);

    console.log(`\nEvent digest match: ${diff.eventDigestMatch ? 'YES' : 'NO'}`);
    console.log(`First divergent mark: ${diff.firstDivergentMark ?? 'none'}`);
    console.log(`Verdict: ${diff.verdictDelta.overallA} -> ${diff.verdictDelta.overallB}`);
    console.log(`Findings added: ${diff.verdictDelta.findingsAdded.length}`);
    console.log(`Findings removed: ${diff.verdictDelta.findingsRemoved.length}`);
    console.log(`Findings changed: ${diff.verdictDelta.findingsChanged.length}`);
    console.log(`Frame deltas: ${diff.frameHashDeltas.length}`);
    console.log(`Gate snapshot deltas: ${diff.gateSnapshotDeltas}`);
    console.log(`Event count delta: ${diff.eventCountDelta}`);
    console.log(`Mark count delta: ${diff.markCountDelta}`);
    return 0;
  } catch (error) {
    return fail(`Error: ${error instanceof Error ? error.message : String(error)}`);
  }
}

export const diffCommand = {
  name: 'diff',
  description: 'Compare two runs',
  usage: 'senars observe diff <runA> <runB>',
  execute: cmdDiff,
};