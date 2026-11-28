import { getLogger } from './logger.js';
import { diffRuns, type DiffResult } from './diff.js';
import { findBundle } from './bundle.js';
import { findBaselineRun, calculateFrameSimilarity, buildDriftDetails, DriftResult, SKIPPED } from './drift-utils.js';

const logger = getLogger('ObserveDrift');

export type { DriftResult };

export async function runDriftGate(currentRunId: string): Promise<DriftResult> {
  const baselineRunId = await findBaselineRun(currentRunId);
  if (!baselineRunId) return SKIPPED('No baseline run found; drift check skipped');

  const baselineBundleDir = findBundle(baselineRunId);
  if (!baselineBundleDir) return SKIPPED('Baseline bundle not found; drift check skipped');

  const diff = await diffRuns(baselineRunId, currentRunId);

  const frameSimilarity = calculateFrameSimilarity(diff);
  const gateStateMatch = diff.gateSnapshotDeltas === 0;
  const eventDigestMatch = diff.eventDigestMatch;
  const passed = eventDigestMatch && frameSimilarity > 0.95 && gateStateMatch;

  const details = buildDriftDetails(diff, frameSimilarity, gateStateMatch, eventDigestMatch);

  return { passed, baselineRunId, currentRunId, eventDigestMatch, frameSimilarity, gateStateMatch, details };
}