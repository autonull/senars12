import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import { getLogger } from '../logger.js';
import { hashContent } from '../bundle.js';
import type { Manifest, Mark } from '../schema.js';

const logger = getLogger('ManifestBuilder');

export interface ManifestBuilderOptions {
  bundleDir: string;
  lane: 'hermetic' | 'live';
  castFile: string;
  videoPath: string;
  tracePath: string;
}

export async function buildManifest(
  options: ManifestBuilderOptions,
  marks: Mark[],
  frameHashes: FrameHash[],
  eventDigest: string,
  eventSeq: number,
  runId: string
): Promise<Manifest> {
  const { hash } = await import('./hash.js');
  const artifactHashes = {
    'console.cast': await hash(options.castFile),
    'ui.webm': await hash(options.videoPath),
    'ui-trace.zip': await hash(options.tracePath),
    'events.jsonl': eventDigest,
    frames: hashContent(JSON.stringify(frameHashes)),
  };

  const gitSha = await getGitSha();

  return {
    runId,
    program: {},
    gitSha,
    seed: '',
    lane: options.lane,
    marks,
    artifactHashes,
    eventDigest,
    fromSeq: 1,
    toSeq: eventSeq,
  };
}

async function getGitSha(): Promise<string> {
  try {
    const { execSync } = await import('node:child_process');
    return execSync('git rev-parse HEAD', { encoding: 'utf-8' }).trim();
  } catch {
    return 'unknown';
  }
}

export interface FrameHash {
  hash: string;
  timestamp: number;
  markId: string;
}

async function hash(path: string): Promise<string> {
  try {
    return hashContent(await fs.readFile(path));
  } catch {
    return 'missing';
  }
}