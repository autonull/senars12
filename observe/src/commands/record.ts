import type { Flags } from '@senars/util/cli';
import { observeRecord } from '../run/index.js';
import { fail } from './helpers.js';

async function cmdRecord(flags: Flags): Promise<number> {
  const command = flags.str('--command', '') || flags.str('-c', '');
  const name = flags.str('--name', '') || flags.str('-n', '');
  if (!command || !name) return fail('Error: --command and --name required');

  const surfaces = (flags.str('--surfaces', '') || flags.str('-s', '') || 'console').split(',') as (
    | 'console'
    | 'ui'
  )[];
  const lane = flags.has('--live') ? 'live' : 'hermetic';
  const uiUrl = flags.str('--ui-url', '') || flags.str('-u', '');

  console.log(`Recording command: ${command}`);
  const result = await observeRecord(command, name, surfaces, lane, uiUrl);
  console.log(`Recording completed: ${result.runId}`);
  return 0;
}

export const recordCommand = {
  name: 'record',
  description: 'Record any command (debugging/education)',
  usage:
    'senars observe record --command <cmd> --name <name> [--surfaces console,ui] [--ui-url <url>] [--live]',
  execute: cmdRecord,
};
