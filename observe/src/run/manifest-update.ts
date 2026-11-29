import type { Manifest } from '../schema.js';
import type { ObserveProgram } from '../programs.js';
import type { ScenarioResult } from '@senars/tools/adapters/scenario-execute';

export function updateManifest(manifest: Manifest, runId: string, program: ObserveProgram, eventSeq: number, scenarioResult?: ScenarioResult): void {
  manifest.runId = runId;
  manifest.program = program;
  manifest.seed = program.metadata.seed;
  manifest.fromSeq = 1;
  manifest.toSeq = eventSeq;
  if (scenarioResult) manifest.scenarioResult = scenarioResult;
}