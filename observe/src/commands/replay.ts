import type { Flags } from '@senars/util/cli';
import { findBundle } from '../bundle.js';
import { fail, requireBundle, serveBundle } from './helpers.js';
import { join } from 'node:path';
import { promises as fs } from 'node:fs';
import { getLogger } from '../logger.js';

const logger = getLogger('ObserveReplay');

async function replayCast(castPath: string, speed: string): Promise<void> {
  logger.info('Replaying cast', { castPath, speed });

  const content = await fs.readFile(castPath, 'utf-8');
  const lines = content.trim().split('\n').filter(Boolean);

  const speedMultiplier = parseSpeed(speed);
  let lastTime = 0;

  for (const line of lines) {
    try {
      const parsed = JSON.parse(line);
      if (!Array.isArray(parsed) || parsed.length < 3) continue;
      const [time, type, data] = parsed as [number, string, string];
      const delay = (time - lastTime) * 1000 / speedMultiplier;
      if (delay > 0) await sleep(delay);

      if (type === 'o') process.stdout.write(data);
      lastTime = time;
    } catch {
      // Skip malformed lines
    }
  }
}

function parseSpeed(speed: string): number {
  const match = speed.match(/^(\d+)x?$/);
  return match?.[1] ? parseInt(match[1], 10) : 1;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function cmdReplay(flags: Flags): Promise<number> {
  const runId = flags.positional.shift();
  const speed = flags.str('speed', '') || '1x';
  const serve = flags.has('serve');
  const port = parseInt(flags.str('port', '') || '8080', 10);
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