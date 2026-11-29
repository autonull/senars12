import type { Flags } from '@senars/util/cli';
import { bisect } from '../bisect.js';
import type { ScenarioProfile } from '../programs.js';
import { fail } from './helpers.js';

export async function cmdBisect(flags: Flags): Promise<number> {
  const programId = flags.str('--program', '');
  const goodSha = flags.str('--good', '');
  const badSha = flags.str('--bad', '');
  if (!programId || !goodSha || !badSha) return fail('Error: --program, --good, --bad required');

  try {
    console.log(`Bisecting: ${programId} from ${goodSha} to ${badSha}`);
    const result = await bisect(programId as ScenarioProfile, goodSha, badSha);

    console.log(`\nBad commit: ${result.badCommit || 'not found'}`);
    console.log(`Tested commits: ${result.testedCommits.length}`);
    for (const tc of result.testedCommits) console.log(`  ${tc.sha.slice(0, 8)} ${tc.match ? '✓' : '✗'} ${tc.eventDigest.slice(0, 16)}`);
    return result.badCommit ? 0 : 1;
  } catch (error) {
    return fail(`Error: ${error instanceof Error ? error.message : String(error)}`);
  }
}

export const bisectCommand = {
  name: 'bisect',
  description: 'Bisect regression',
  usage: 'senars observe bisect --program <id> --good <sha> --bad <sha>',
  execute: cmdBisect,
};