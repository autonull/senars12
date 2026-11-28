import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import { getLogger } from './logger.js';
import type { Manifest, Verdict, Finding, CheckResult, Mark } from './schema.js';
import type { ObserveProgram } from './programs.js';
import { findBundle, readBundle, Paths } from './bundle.js';
import { buildTourSteps, buildTourSummary, renderTourMarkdown, TourStep, GeneratedTour } from './tour-builders.js';

const logger = getLogger('ObserveTour');

export type { TourStep, GeneratedTour } from './tour-builders.js';
export { buildTourSteps, buildTourSummary, renderTourMarkdown } from './tour-builders.js';

export async function generateTour(runId: string): Promise<GeneratedTour> {
  const bundleDir = findBundle(runId);
  if (!bundleDir) throw new Error(`Bundle not found: ${runId}`);

  const data = await readBundle(bundleDir);
  const manifest = data.manifest!;
  const verdict = data.verdict!;
  const checks = data.checks;
  const marks = data.marks;
  const frames = data.frames;

  const program = manifest.program as ObserveProgram;
  const steps = buildTourSteps(marks, verdict, checks, frames, program);
  const summary = buildTourSummary(verdict, checks, steps.length);

  return { runId, programName: program.name, generatedAt: new Date().toISOString(), steps, summary };
}

export async function saveTour(tour: GeneratedTour, outputPath?: string): Promise<string> {
  const path = outputPath || join(Paths.generatedTours, `${tour.runId}-tour.json`);
  await fs.mkdir(join(path, '..'), { recursive: true });
  await fs.writeFile(path, JSON.stringify(tour, null, 2));
  return path;
}

export async function saveTourMarkdown(markdown: string, runId: string, outputPath?: string): Promise<string> {
  const path = outputPath || join(Paths.generatedTours, `${runId}-tour.md`);
  await fs.mkdir(join(path, '..'), { recursive: true });
  await fs.writeFile(path, markdown);
  return path;
}