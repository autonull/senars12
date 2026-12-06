import type { ScenarioResult } from '@senars/tools/adapters/scenario-execute';
import { createHash } from 'crypto';
import type { ObserveProgram } from '../programs.js';
import type { Manifest } from '../schema.js';

export function updateManifest(
  manifest: Manifest,
  runId: string,
  program: ObserveProgram,
  eventSeq: number,
  scenarioResult?: ScenarioResult
): void {
  manifest.runId = runId;
  manifest.program = program;
  manifest.seed = program.metadata.seed;
  manifest.fromSeq = 1;
  manifest.toSeq = eventSeq;
  if (scenarioResult) manifest.scenarioResult = scenarioResult;
  // Compute and store content hash for integrity verification
  const content = JSON.stringify(manifest, Object.keys(manifest).sort());
  manifest.contentHash = createHash('sha256').update(content).digest('hex');
}
