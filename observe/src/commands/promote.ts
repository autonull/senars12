import type { Flags } from '@senars/util/cli';
import { readFile } from 'node:fs/promises';
import { promoteRun } from '../promote/index.js';
import { findBundle, readBundle } from '../bundle.js';
import { fail } from './helpers.js';
import { getLogger } from '../logger.js';

const logger = getLogger('ObservePromote');

export async function cmdPromote(flags: Flags): Promise<number> {
  const runId = flags.positional.shift();
  const taskPath = flags.str('--task', '');
  const force = flags.bool('--force');

  if (!runId) return fail('Error: runId required');

  try {
    console.log(`Promoting run: ${runId}`);

    // If task path provided, check risk tier
    if (taskPath) {
      const taskContent = await readFile(taskPath, 'utf-8');
      const task = JSON.parse(taskContent);

      console.log(`Risk tier: ${task.riskTier}`);
      if (task.riskTier === 'high' && !force) {
        return fail('High-risk repair requires --force flag and manual approval');
      }
      if (task.riskTier === 'medium' && !force) {
        return fail('Medium-risk repair requires --force flag for review approval');
      }
      if (task.riskTier === 'low') {
        console.log('Low-risk repair: auto-promotion allowed');
      }
    }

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
  description: 'Promote verified fix to regression fixture (respects risk tier)',
  usage: 'senars observe promote <runId> [--task <file>] [--force]',
  execute: cmdPromote,
};