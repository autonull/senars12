import type { Flags } from '@senars/util/cli';
import { verifyTask } from '../verify.js';
import { fail } from './helpers.js';
import { observeCommandMeta } from './meta.js';

async function cmdVerify(flags: Flags): Promise<number> {
  const taskPath = flags.str('--task', '');
  const worktreePath = flags.str('--worktree', '');
  if (!taskPath || !worktreePath) return fail('Error: --task and --worktree required');

  console.log(`Verifying task: ${taskPath}`);
  const result = await verifyTask(taskPath, worktreePath);

  console.log(`\nVerification: ${result.accepted ? 'ACCEPTED' : 'REJECTED'}`);
  console.log(`Run: ${result.runId}`);
  for (const detail of result.details) console.log(`  ${detail}`);
  return result.accepted ? 0 : 1;
}

export const verifyCommand = {
  ...observeCommandMeta('verify'),
  execute: cmdVerify,
};
