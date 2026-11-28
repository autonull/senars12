import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import { getLogger } from './logger.js';
import type { Manifest, Finding } from './schema.js';
import { replay } from '@senars/log/replay';
import { LogStore } from '@senars/log/store';
import type { CognitiveEvent } from '@senars/schemas/cognitive-events';
import { findBundle, readBundle, findFirstDivergentMark, Paths } from './bundle.js';

const logger = getLogger('ObserveDiff');

export interface DiffResult {
  runA: string;
  runB: string;
  eventDigestMatch: boolean;
  firstDivergentMark?: string;
  verdictDelta: {
    overallA: string;
    overallB: string;
    findingsAdded: Finding[];
    findingsRemoved: Finding[];
    findingsChanged: Array<{ signature: string; severityA: string; severityB: string }>;
  };
  frameHashDeltas: Array<{ markId: string; hashA: string; hashB: string }>;
  gateSnapshotDeltas: number;
  eventCountDelta: number;
  markCountDelta: number;
}

export interface DriftResult {
  passed: boolean;
  baselineRunId: string;
  currentRunId: string;
  eventDigestMatch: boolean;
  frameSimilarity: number;
  gateStateMatch: boolean;
  details: string[];
}

const SKIPPED = (msg: string): DriftResult => ({ passed: true, baselineRunId: '', currentRunId: '', eventDigestMatch: true, frameSimilarity: 1, gateStateMatch: true, details: [msg] });

export async function diffRuns(runA: string, runB: string): Promise<DiffResult> {
  const [bundleA, bundleB] = [findBundle(runA), findBundle(runB)];
  if (!bundleA || !bundleB) throw new Error(`Bundle not found: ${!bundleA ? runA : runB}`);

  const [dataA, dataB] = await Promise.all([readBundle(bundleA), readBundle(bundleB)]);

  const manifestA = dataA.manifest!;
  const manifestB = dataB.manifest!;
  const marksA = dataA.marks;
  const marksB = dataB.marks;
  const framesA = dataA.frames;
  const framesB = dataB.frames;
  const verdictA = dataA.verdict!;
  const verdictB = dataB.verdict!;
  const eventsA = dataA.events;
  const eventsB = dataB.events;

  const eventDigestMatch = manifestA.eventDigest === manifestB.eventDigest;

  const markMapB = new Map(marksB.map((m) => [m.id, m]));
  const frameMapB = new Map(framesB.map((f) => [f.markId, f.hash]));

  let firstDivergentMark: string | undefined;
  for (const mark of marksA) {
    if (!markMapB.has(mark.id)) { firstDivergentMark = mark.id; break; }
    const frameA = framesA.find((f) => f.markId === mark.id);
    const hashB = frameMapB.get(mark.id);
    if (frameA && hashB && frameA.hash !== hashB) { firstDivergentMark = mark.id; break; }
  }

  const findingsA = new Map(verdictA.findings.map((f) => [f.signature, f]));
  const findingsB = new Map(verdictB.findings.map((f) => [f.signature, f]));

  const findingsAdded: Finding[] = [], findingsRemoved: Finding[] = [], findingsChanged: Array<{ signature: string; severityA: string; severityB: string }> = [];

  for (const [sig, finding] of findingsB) {
    if (!findingsA.has(sig)) findingsAdded.push(finding);
    else if (findingsA.get(sig)!.severity !== finding.severity) findingsChanged.push({ signature: sig, severityA: findingsA.get(sig)!.severity, severityB: finding.severity });
  }
  for (const [sig, finding] of findingsA) if (!findingsB.has(sig)) findingsRemoved.push(finding);

  const frameHashDeltas: Array<{ markId: string; hashA: string; hashB: string }> = [];
  for (const frameA of framesA) {
    const hashB = frameMapB.get(frameA.markId);
    if (hashB && frameA.hash !== hashB) frameHashDeltas.push({ markId: frameA.markId, hashA: frameA.hash, hashB });
  }

  let gateSnapshotDeltas = 0;
  try {
    const [stateA, stateB] = await Promise.all([
      replayCognitiveState(bundleA, manifestA.fromSeq, manifestA.toSeq),
      replayCognitiveState(bundleB, manifestB.fromSeq, manifestB.toSeq),
    ]);
    if (JSON.stringify(stateA) !== JSON.stringify(stateB)) gateSnapshotDeltas = 1;
  } catch (error) {
    logger.warn('Could not compare gate snapshots', { error });
    gateSnapshotDeltas = -1;
  }

  return { runA, runB, eventDigestMatch, firstDivergentMark, verdictDelta: { overallA: verdictA.overall, overallB: verdictB.overall, findingsAdded, findingsRemoved, findingsChanged }, frameHashDeltas, gateSnapshotDeltas, eventCountDelta: eventsB.length - eventsA.length, markCountDelta: marksB.length - marksA.length };
}

export async function runDriftGate(currentRunId: string): Promise<DriftResult> {
  const baselineRunId = await findBaselineRun(currentRunId);
  if (!baselineRunId) return SKIPPED('No baseline run found; drift check skipped');

  if (!findBundle(baselineRunId)) return SKIPPED('Baseline bundle not found; drift check skipped');

  const diff = await diffRuns(baselineRunId, currentRunId);

  const frameSimilarity = diff.frameHashDeltas.length === 0 ? 1 : 1 - diff.frameHashDeltas.length / (diff.frameHashDeltas.length + Math.max(diff.verdictDelta.findingsAdded.length, diff.verdictDelta.findingsRemoved.length));
  const gateStateMatch = diff.gateSnapshotDeltas === 0;
  const passed = diff.eventDigestMatch && frameSimilarity > 0.95 && gateStateMatch;

  const details: string[] = [];
  if (!diff.eventDigestMatch) details.push('Event digest mismatch - event log changed');
  if (frameSimilarity <= 0.95) details.push(`Frame similarity below threshold: ${(frameSimilarity * 100).toFixed(1)}%`);
  if (!gateStateMatch) details.push('Gate state changed between runs');
  if (diff.verdictDelta.findingsAdded.length > 0) details.push(`${diff.verdictDelta.findingsAdded.length} new findings detected`);
  if (diff.verdictDelta.findingsRemoved.length > 0) details.push(`${diff.verdictDelta.findingsRemoved.length} findings resolved`);
  if (diff.verdictDelta.findingsChanged.length > 0) details.push(`${diff.verdictDelta.findingsChanged.length} findings changed severity`);

  return { passed, baselineRunId, currentRunId, eventDigestMatch: diff.eventDigestMatch, frameSimilarity, gateStateMatch, details };
}

async function findBaselineRun(currentRunId: string): Promise<string | null> {
  try {
    for (const entry of await fs.readdir(Paths.fixturesObserve)) {
      try {
        const manifest = JSON.parse(await fs.readFile(join(Paths.fixturesObserve, entry, 'manifest.json'), 'utf-8')) as Manifest;
        if ((manifest.fixedRunId === currentRunId || manifest.originalRunId === currentRunId) && findBundle(entry)) return entry;
      } catch {}
    }
  } catch {}
  return null;
}

async function replayCognitiveState(bundleDir: string, fromSeq: number, toSeq: number): Promise<any> {
  const store = new LogStore({ dir: join(bundleDir, '..', '..', 'data', 'log') });
  await store.open();
  try {
    const initialState = { gates: [], beliefs: [], concepts: [] };
    const reducer = (state: any, event: CognitiveEvent) => {
      if (event.type?.startsWith('gate.')) state.gates.push({ type: event.type, payload: event.payload });
      if (event.type === 'belief.revised' || event.type === 'belief.added') state.beliefs.push(event.payload);
      if (event.type === 'concept.activated') state.concepts.push(event.payload);
      return state;
    };
    const result = await replay(store, { initialState, reducer, fromSeq, toSeq });
    return result.state;
  } finally {
    await store.close();
  }
}