import type { Manifest } from '../schema.js';
import type { ObserveProgram } from '../programs.js';

export function updateManifest(manifest: Manifest, runId: string, program: ObserveProgram, eventSeq: number): void {
  manifest.runId = runId;
  manifest.program = program;
  manifest.seed = program.metadata.seed;
  manifest.fromSeq = 1;
  manifest.toSeq = eventSeq;
}