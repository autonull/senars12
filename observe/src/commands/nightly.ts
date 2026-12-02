import { execSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { Flags } from '@senars/util/cli';
import {
  compareNightly,
  type NightlyReport,
  type NightlySample,
  renderNightlyReport,
} from '../nightly.js';
import { getObserveProgram, listObservePrograms, type ScenarioProfile } from '../programs.js';
import { type ObserveRunResult, observeRun } from '../run/index.js';
import { fail } from './helpers.js';

const DEFAULT_DIR = '.cache/observe/nightly';
interface NightlyOptions {
  deps: any;
  seeds: number;
  programs: ScenarioProfile[];
}

const sampleOf = (result: ObserveRunResult, program: string, seed: number): NightlySample => {
  const seconds = result.duration_ms / 1000;
  const events = Math.max(0, result.manifest.toSeq - result.manifest.fromSeq);
  return {
    program,
    seed,
    runId: result.runId,
    digest: result.eventDigest,
    verdict: result.verdict.overall,
    findings: result.verdict.findings.length,
    durationMs: result.duration_ms,
    events,
    eventsPerSecond: seconds > 0 ? events / seconds : 0,
    marksPerSecond: seconds > 0 ? result.manifest.marks.length / seconds : 0,
  };
};

const gitSha = (): string => {
  try {
    return execSync('git rev-parse --short HEAD', { encoding: 'utf-8' }).trim();
  } catch {
    return 'unknown';
  }
};

async function capture(options: NightlyOptions): Promise<NightlyReport> {
  const samples: NightlySample[] = [];
  for (const programId of options.programs) {
    for (let seed = 1; seed <= options.seeds; seed++) {
      const program = await getObserveProgram(programId, `nightly-${seed}`);
      program.observe.lane = 'hermetic';
      program.observe.surfaces = ['console'];
      const result = await observeRun({ program, deps: options.deps, runReview: false, seed });
      samples.push(sampleOf(result, programId, seed));
      console.log(
        `  ${programId} seed ${seed}: ${result.verdict.overall.toUpperCase()} (${result.duration_ms}ms, ${result.eventDigest.slice(0, 12)})`
      );
    }
  }
  return { capturedAt: new Date().toISOString(), gitSha: gitSha(), samples };
}

async function loadReport(path: string): Promise<NightlyReport | null> {
  try {
    return JSON.parse(await readFile(path, 'utf-8')) as NightlyReport;
  } catch {
    return null;
  }
}

export async function cmdNightly(flags: Flags, { deps }: { deps: any }): Promise<number> {
  const programIds = (flags.str('--programs', '') || '')
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean) as ScenarioProfile[];
  const allPrograms = (await listObservePrograms()).map(
    (program) => program.name
  ) as ScenarioProfile[];
  const programs = flags.bool('--quick')
    ? (['contradictory_sensors', 'regression'].filter((id) =>
        allPrograms.includes(id as ScenarioProfile)
      ) as ScenarioProfile[])
    : programIds.length > 0
      ? programIds
      : allPrograms;
  const dir = flags.str('--dir', DEFAULT_DIR);
  const summaryPath = join(dir, 'summary.json');
  const baselinePath = join(dir, 'baseline.json');

  const current = await capture({
    deps,
    seeds: flags.num('--seeds', 5),
    programs,
  });
  await mkdir(dirname(summaryPath), { recursive: true });
  await writeFile(summaryPath, JSON.stringify(current, null, 2));

  const baseline = await loadReport(baselinePath);
  if (flags.bool('--update-baseline') || !baseline) {
    await writeFile(baselinePath, JSON.stringify(current, null, 2));
    console.log(
      baseline
        ? `Baseline updated: ${baselinePath}`
        : `No baseline found; captured the first one at ${baselinePath}`
    );
    return 0;
  }

  // Refuse to save over the failure: the baseline stays the last green capture.
  const regressions = compareNightly(baseline, current, flags.num('--threshold', 0.25));
  console.log(`\n${renderNightlyReport(current, regressions)}`);
  console.log(`\nSummary: ${summaryPath}`);
  return regressions.length === 0 ? 0 : 1;
}

export const nightlyCommand = {
  name: 'nightly',
  description: 'Run every program across seeds and compare against the performance baseline',
  usage:
    'senars observe nightly [--seeds <n>] [--programs <id,...>] [--quick] [--threshold <ratio>] [--update-baseline]',
  execute: cmdNightly,
};
