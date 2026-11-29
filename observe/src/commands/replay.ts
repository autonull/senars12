import type { Flags } from '@senars/util/cli';
import { findBundle } from '../bundle.js';
import { replayCast } from '../replay.js';
import { fail, requireBundle, serveBundle } from './helpers.js';
import { join } from 'node:path';

export async function cmdReplay(flags: Flags): Promise<number> {
  const runId = flags.positional.shift();
  const speed = flags.str('--speed', '') || '1x';
  const serve = flags.has('--serve');
  const port = parseInt(flags.str('--port', '') || '8080', 10);
  if (!runId) return fail('Error: runId required');

  try {
    const bundleDir = requireBundle(runId, flags);
    if (serve) return serveBundle(bundleDir, port);
    await replayCast(join(bundleDir, 'console.cast'), speed);
    return 0;
  } catch (error) {
    return fail(`Error: ${error instanceof Error ? error.message : String(error)}`);
  }
}

export const replayCommand = {
  name: 'replay',
  description: 'Replay console cast or serve video',
  usage: 'senars observe replay <runId> [--speed 1x|2x|4x] [--serve] [--port <n>]',
  execute: cmdReplay,
};