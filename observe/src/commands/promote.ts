import type { Flags } from '@senars/util/cli';
import { promoteRun } from '../promote/index.js';
import { fail } from './helpers.js';

export async function cmdPromote(flags: Flags): Promise<number> {
  const runId = flags.positional.shift();
  if (!runId) return fail('Error: runId required');

  try {
    console.log(`Promoting run: ${runId}`);
    const result = await promoteRun(runId);
    console.log(`\nPromoted to fixture: ${result.profileName}`);
    console.log(`Path: ${result.fixturePath}`);
    if (result.hardeningSuggestion) console.log('Hardening suggestion generated');
    return 0;
  } catch (error) {
    return fail(`Error: ${error instanceof Error ? error.message : String(error)}`);
  }
}

export const promoteCommand = {
  name: 'promote',
  description: 'Promote verified fix to regression fixture',
  usage: 'senars observe promote <runId>',
  execute: cmdPromote,
};