import type { Flags } from '@senars/util/cli';
import { getObserveProgram, type ScenarioProfile } from '../programs.js';
import { observeRun, type ObserveRunResult } from '../run/index.js';
import { Paths } from '../bundle.js';
import { fail, applySurfaceOptions, publishRun } from './helpers.js';

export async function cmdRun(flags: Flags, { deps }: { deps: any }): Promise<number> {
  const programId = flags.str('--program', '') || flags.str('-p', '');
  if (!programId) return fail('Error: --program required');

  const program = await getObserveProgram(programId as ScenarioProfile, `cli-${Date.now()}`);
  applySurfaceOptions(program, flags);

  console.log(`Running observe program: ${program.name} (${program.observe.lane})`);
  if (program.observe.surfaces.includes('ui')) console.log(`  UI recording enabled${program.observe.uiUrl ? ` -> ${program.observe.uiUrl}` : ''}`);

  const result = await observeRun({ program, deps, runReview: true });

  console.log(`\nRun completed: ${result.runId}`);
  console.log(`Verdict: ${result.verdict.overall.toUpperCase()}`);
  console.log(`Findings: ${result.verdict.findings.length}`);

  if (flags.has('--publish')) await publishRun(result);
  return result.verdict.overall === 'pass' ? 0 : 1;
}

export const runCommand = {
  name: 'run',
  description: 'Run a program with observation',
  usage: 'senars observe run --program <id> [--live] [--surfaces console,ui] [--ui-url <url>] [--publish]',
  execute: cmdRun,
};