import type { Flags } from '@senars/util/cli';
import { bisect, bisectByRepairTask, replayRepairTask } from '../bisect.js';
import type { ScenarioProfile } from '../programs.js';
import { fail } from './helpers.js';
import { observeCommandMeta } from './meta.js';

async function cmdBisect(flags: Flags): Promise<number> {
  const programId = flags.str('--program', '');
  const goodSha = flags.str('--good', '');
  const badSha = flags.str('--bad', '');
  const taskSignature = flags.str('--task-signature', '') || flags.str('--signature', '');

  if (!programId || !goodSha || !badSha) return fail('Error: --program, --good, --bad required');

  try {
    let result: Awaited<ReturnType<typeof bisect>>;
    if (taskSignature) {
      console.log(`Bisecting by repair task signature: ${taskSignature}`);
      result = await bisectByRepairTask({ programId, goodSha, badSha, taskSignature });
    } else {
      console.log(`Bisecting: ${programId} from ${goodSha} to ${badSha}`);
      result = await bisect(programId as ScenarioProfile, goodSha, badSha);
    }

    console.log(`\nBad commit: ${result.badCommit || 'not found'}`);
    console.log(`Tested commits: ${result.testedCommits.length}`);
    for (const tc of result.testedCommits) {
      const taskInfo = tc.taskId ? ` (task: ${tc.taskId})` : '';
      console.log(
        `  ${tc.sha.slice(0, 8)} ${tc.match ? '✓' : '✗'} ${tc.eventDigest.slice(0, 16)}${taskInfo}`
      );
    }
    return result.badCommit ? 0 : 1;
  } catch (error) {
    return fail(`Error: ${error instanceof Error ? error.message : String(error)}`);
  }
}

async function cmdReplayTask(flags: Flags): Promise<number> {
  const taskId = flags.str('--task', '') || flags.positional[0];
  const targetSha = flags.str('--commit', '') || flags.str('--sha', '');
  if (!taskId || !targetSha) return fail('Error: --task <id> --commit <sha> required');

  try {
    console.log(`Replaying repair task ${taskId} at commit ${targetSha}`);
    const result = await replayRepairTask(taskId, targetSha);

    console.log(`\nSuccess: ${result.success}`);
    console.log(`Verdict before: ${result.verdictBefore}`);
    console.log(`Verdict after: ${result.verdictAfter}`);
    return result.success ? 0 : 1;
  } catch (error) {
    return fail(`Error: ${error instanceof Error ? error.message : String(error)}`);
  }
}

export const bisectCommand = {
  ...observeCommandMeta('bisect'),
  execute: cmdBisect,
};

export const replayTaskCommand = {
  ...observeCommandMeta('replay-task'),
  execute: cmdReplayTask,
};
