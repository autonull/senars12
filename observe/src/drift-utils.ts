import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import type { Manifest } from './schema.js';
import { diffRuns, type DiffResult } from './diff.js';
import { findBundle, Paths } from './bundle.js';
import { getLogger } from './logger.js';

const logger = getLogger('ObserveDriftUtils');

export interface DriftResult {
  passed: boolean;
  baselineRunId: string;
  currentRunId: string;
  eventDigestMatch: boolean;
  frameSimilarity: number;
  gateStateMatch: boolean;
  details: string[];
}

export const SKIPPED = (msg: string): DriftResult => ({
  passed: true,
  baselineRunId: '',
  currentRunId: '',
  eventDigestMatch: true,
  frameSimilarity: 1,
  gateStateMatch: true,
  details: [msg],
});

export async function findBaselineRun(currentRunId: string): Promise<string | null> {
  try {
    for (const entry of await fs.readdir(Paths.fixturesObserve)) {
      try {
        const manifest = JSON.parse(await fs.readFile(join(Paths.fixturesObserve, entry, 'manifest.json'), 'utf-8')) as Manifest;
        if ((manifest.fixedRunId === currentRunId || manifest.originalRunId === currentRunId) && findBundle(entry)) {
          return entry;
        }
      } catch {}
    }
  } catch {}
  return null;
}

export function calculateFrameSimilarity(diff: DiffResult): number {
  if (diff.frameHashDeltas.length === 0) return 1;
  const totalFrames = diff.frameHashDeltas.length + Math.max(diff.verdictDelta.findingsAdded.length, diff.verdictDelta.findingsRemoved.length);
  return totalFrames === 0 ? 1 : 1 - diff.frameHashDeltas.length / totalFrames;
}

export function buildDriftDetails(diff: DiffResult, frameSimilarity: number, gateStateMatch: boolean, eventDigestMatch: boolean): string[] {
  const details: string[] = [];
  if (!eventDigestMatch) details.push('Event digest mismatch - event log changed');
  if (frameSimilarity <= 0.95) details.push(`Frame similarity below threshold: ${(frameSimilarity * 100).toFixed(1)}%`);
  if (!gateStateMatch) details.push('Gate state changed between runs');
  if (diff.verdictDelta.findingsAdded.length > 0) details.push(`${diff.verdictDelta.findingsAdded.length} new findings detected`);
  if (diff.verdictDelta.findingsRemoved.length > 0) details.push(`${diff.verdictDelta.findingsRemoved.length} findings resolved`);
  if (diff.verdictDelta.findingsChanged.length > 0) details.push(`${diff.verdictDelta.findingsChanged.length} findings changed severity`);
  return details;
}