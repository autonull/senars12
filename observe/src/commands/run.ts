import type { Flags } from '@senars/util/cli';
import { getObserveProgram, listObservePrograms, SCENARIO_PROFILES, type ScenarioProfile } from '../programs.js';
import { observeRun, type ObserveRunResult } from '../run/index.js';
import { Paths } from '../bundle.js';
import { fail, applySurfaceOptions, publishRun } from './helpers.js';
import { runLiveWithTour } from '../tour-controller.js';

export async function cmdRun(flags: Flags, { deps }: { deps: any }): Promise<number> {
  const programId = flags.str('--program', '') || flags.str('-p', '');
  if (!programId) return fail('Error: --program required');

  // Support --program all to run all programs
  if (programId === 'all') {
    return runAllPrograms(flags, deps);
  }

  const program = await getObserveProgram(programId as ScenarioProfile, `cli-${Date.now()}`);
  applySurfaceOptions(program, flags);

  console.log(`Running observe program: ${program.name} (${program.observe.lane})`);
  if (program.observe.surfaces.includes('ui')) console.log(`  UI recording enabled${program.observe.uiUrl ? ` -> ${program.observe.uiUrl}` : ''}`);

  const seedFlag = flags.str('--seed', '');
  const seed = seedFlag ? Number(seedFlag) : undefined;

  const result = await observeRun({
    program,
    deps,
    runReview: true,
    seed: Number.isFinite(seed) ? seed : undefined,
  });

  console.log(`\nRun completed: ${result.runId}`);
  console.log(`Verdict: ${result.verdict.overall.toUpperCase()}`);
  console.log(`Findings: ${result.verdict.findings.length}`);

  if (flags.has('--publish')) await publishRun(result);
  return result.verdict.overall === 'pass' ? 0 : 1;
}

async function runAllPrograms(flags: Flags, deps: any): Promise<number> {
  console.log('Running all observe programs...');
  const programs = await listObservePrograms();
  
  let exitCode = 0;
  for (const program of programs) {
    applySurfaceOptions(program, flags);
    console.log(`\n--- Running: ${program.name} ---`);
    try {
      const result = await observeRun({ program, deps, runReview: true });
      console.log(`Verdict: ${result.verdict.overall.toUpperCase()} | Findings: ${result.verdict.findings.length} | Duration: ${(result.duration_ms / 1000).toFixed(1)}s`);
      if (result.verdict.overall !== 'pass') exitCode = 1;
    } catch (error) {
      console.error(`Failed: ${error instanceof Error ? error.message : String(error)}`);
      exitCode = 1;
    }
  }
  
  console.log(`\n=== All programs completed (exit code: ${exitCode}) ===`);
  return exitCode;
}

async function runWithWatch(programId: string, flags: Flags, deps: any): Promise<number> {
  const { watch } = await import('node:fs');
  const { resolve } = await import('node:path');

  let currentRun: { runId: string; verdict: any } | null = null;
  let isRunning = false;

  async function runOnce(): Promise<void> {
    if (isRunning) return;
    isRunning = true;

    try {
      const program = await getObserveProgram(programId as ScenarioProfile, `cli-${Date.now()}`);
      applySurfaceOptions(program, flags);

      console.log(`\n🔄 Running: ${program.name}...`);
      const result = await observeRun({ program, deps, runReview: true });
      currentRun = { runId: result.runId, verdict: result.verdict };

      console.log(`   Verdict: ${result.verdict.overall.toUpperCase()} | Findings: ${result.verdict.findings.length} | ${(result.duration_ms / 1000).toFixed(1)}s`);
    } catch (error) {
      console.error(`   Failed: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      isRunning = false;
    }
  }

  // Initial run
  await runOnce();

  // Watch for changes in observe/ and src/tools/
  const watchPaths = [
    resolve('observe/programs.json'),
    resolve('src/tools/adapters/scenario-execute.ts'),
    resolve('src/tools/adapters/scenario-profiles.ts'),
    resolve('src/tools/adapters/scenario-gen.ts'),
  ];

  console.log('\n👀 Watching for changes... (Ctrl+C to stop)');

  for (const path of watchPaths) {
    watch(path, { persistent: true }, async (eventType) => {
      if (eventType === 'change' && !isRunning) {
        console.log(`\n📝 Change detected: ${path}`);
        await runOnce();
      }
    });
  }

  // Keep process alive
  await new Promise(() => {});
}

async function runLiveWithTourCommand(flags: Flags, deps: any): Promise<number> {
  const programId = flags.str('--program', '');
  const uiUrl = flags.str('--ui-url', '') || flags.str('--url', '');
  const seed = flags.str('--seed', '') || `live-${Date.now()}`;

  if (!programId) return fail('Error: --program required');
  if (!uiUrl) return fail('Error: --ui-url required for live tour');

  const program = await getObserveProgram(programId as ScenarioProfile, seed);
  applySurfaceOptions(program, flags);

  // Force live lane and UI surface
  program.observe.lane = 'live';
  if (!program.observe.surfaces.includes('ui')) program.observe.surfaces.push('ui');
  program.observe.uiUrl = uiUrl;

  console.log(`Running live observation with tour: ${program.name}`);
  console.log(`  UI URL: ${uiUrl}`);

  try {
    const { runId, tour } = await runLiveWithTour(program, uiUrl, seed, deps, {
      keyframeMarks: ['navigation', 'periodic', 'checkpoint', 'error'],
      maxFrames: 100,
      captureIntervalMs: 5000,
    });

    console.log(`\nLive run completed: ${runId}`);
    console.log(`Tour generated: ${tour.steps.length} steps`);
    console.log(`Summary: ${tour.summary.split('\n')[0]}`);

    return tour.summary.includes('pass') ? 0 : 1;
  } catch (error) {
    console.error(`Live run failed: ${error instanceof Error ? error.message : String(error)}`);
    return 1;
  }
}

export const runCommand = {
  name: 'run',
  description: 'Run a program with observation (use --program all for all programs)',
  usage: 'senars observe run --program <id|all> [--seed <n>] [--live] [--surfaces console,ui] [--ui-url <url>] [--publish] [--watch] [--live-tour]',
  execute: async (flags: Flags, { deps }: { deps: any }): Promise<number> => {
    const programId = flags.str('--program', '') || flags.str('-p', '');
    if (!programId) return fail('Error: --program required');

    if (flags.bool('--watch') || flags.bool('-w')) {
      return runWithWatch(programId, flags, deps);
    }

    if (flags.bool('--live-tour')) {
      return runLiveWithTourCommand(flags, deps);
    }

    // Support --program all to run all programs
    if (programId === 'all') {
      return runAllPrograms(flags, deps);
    }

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
  },
};