/**
 * `senars demo diff` — Compare demo recordings between baseline and current.
 */

import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parseFlags } from '@senars/util/cli';
import type { CommandModule } from '../../lib/cli';
import { type HelpSection, standardSections } from '../../lib/cli-utils';
import { runEntrypoint } from '../../lib/fatal-error';
import { loadManifest, type Manifest } from './lib/manifest';
import { getDemoBaselinesDir, getDemoRoot, getDemoRunsDir } from './lib/paths';
import type { DiffReport } from './lib/types';

const ROOT = getDemoRoot(import.meta.url);

const ARTIFACT_NAMES = ['cast', 'webm', 'mp4', 'trace'] as const;

function mapToDiff<T>(
  baselineMap: Map<string, T>,
  currentMap: Map<string, T>
): Array<{ name: string; baseline: T | undefined; current: T | undefined; changed: boolean }> {
  const allKeys = new Set([...baselineMap.keys(), ...currentMap.keys()]);
  return Array.from(allKeys).map((name) => {
    const b = baselineMap.get(name);
    const c = currentMap.get(name);
    return {
      name,
      baseline: b,
      current: c,
      changed: b !== c,
    };
  });
}

export function compareManifests(baseline: Manifest, current: Manifest): DiffReport {
  const assertionMap = new Map(baseline.assertions.map((a) => [a.id, a]));
  const currentAssertionMap = new Map(current.assertions.map((a) => [a.id, a]));

  const allAssertionIds = new Set([...assertionMap.keys(), ...currentAssertionMap.keys()]);
  const assertions = Array.from(allAssertionIds).map((id) => {
    const b = assertionMap.get(id);
    const c = currentAssertionMap.get(id);
    return {
      id,
      baseline: b?.pass ?? false,
      current: c?.pass ?? false,
      changed: (b?.pass ?? false) !== (c?.pass ?? false),
    };
  });

  const artifacts = ARTIFACT_NAMES.map((name) => ({
    name,
    baseline: baseline.artifacts[name],
    current: current.artifacts[name],
    changed: baseline.artifacts[name] !== current.artifacts[name],
  }));

  // Compare metrics
  const baselineMetrics = baseline.metrics ?? {};
  const currentMetrics = current.metrics ?? {};
  const allMetricKeys = new Set([...Object.keys(baselineMetrics), ...Object.keys(currentMetrics)]);
  const metrics = Array.from(allMetricKeys).map((name) => {
    const b = baselineMetrics[name];
    const c = currentMetrics[name];
    return {
      name,
      baseline: b,
      current: c,
      delta: (c ?? 0) - (b ?? 0),
      changed: b !== c,
    };
  });

  return {
    tourId: current.tourId,
    baseline: baseline.runId,
    current: current.runId,
    assertions,
    artifacts,
    metrics,
    durationDeltaMs: current.durationMs - baseline.durationMs,
    gitShaBaseline: baseline.gitSha,
    gitShaCurrent: current.gitSha,
  };
}

const sections: HelpSection[] = [
  standardSections.usage(
    'senars demo diff',
    'Compare demo recordings between baseline and current'
  ),
  {
    title: 'Options',
    lines: [
      '--baseline <name>    Baseline name (directory in .reports/demo-baselines/)',
      '--current <name>     Current run name (directory in .reports/demo-runs/)',
      '--tour <id>          Filter by tour: imagine | induction | contradiction | drift | observe | all',
      '--assert-only        Only compare assertions',
      '--metrics            Compare metrics',
      '--output <file>      Output diff report as JSON',
    ],
  },
  standardSections.examples([
    'senars demo diff --baseline v2.0 --current all-1795926489180',
    'senars demo diff --baseline v2.0 --current all-1795926489180 --tour imagine',
    'senars demo diff --baseline v2.0 --current all-1795926489180 --assert-only',
  ]),
];

export const demoDiffModule: CommandModule = {
  main: async () => {
    const { has, str, list } = parseFlags();

    const baselineName = str('--baseline');
    const currentName = str('--current');
    const tourFilter = str('--tour');
    const assertOnly = has('--assert-only');
    const outputFile = str('--output');

    if (!baselineName || !currentName) {
      console.error('Error: --baseline and --current are required');
      process.exit(1);
    }

    const baselineDir = join(getDemoBaselinesDir(ROOT), baselineName);
    const currentDir = join(getDemoRunsDir(ROOT), currentName);

    if (!existsSync(baselineDir)) {
      console.error(`Baseline directory not found: ${baselineDir}`);
      process.exit(1);
    }
    if (!existsSync(currentDir)) {
      console.error(`Current directory not found: ${currentDir}`);
      process.exit(1);
    }

    // Dynamically discover tour directories
    const baselineTourDirs = readdirSync(baselineDir, { withFileTypes: true })
      .filter((e) => e.isDirectory())
      .map((e) => e.name);
    const currentTourDirs = readdirSync(currentDir, { withFileTypes: true })
      .filter((e) => e.isDirectory())
      .map((e) => e.name);

    // Find common tours
    let tours = baselineTourDirs.filter((t) => currentTourDirs.includes(t));

    if (tourFilter && tourFilter !== 'all') {
      tours = tours.filter((t) => t === tourFilter);
    }

    const reports: DiffReport[] = [];

    for (const tourId of tours) {
      const baselineTourDir = join(baselineDir, tourId);
      const currentTourDir = join(currentDir, tourId);

      if (!existsSync(baselineTourDir) || !existsSync(currentTourDir)) {
        console.warn(`Skipping ${tourId}: missing baseline or current directory`);
        continue;
      }

      const baseline = await loadManifest(baselineTourDir);
      const current = await loadManifest(currentTourDir);

      if (!baseline || !current) {
        console.warn(`Skipping ${tourId}: missing manifest`);
        continue;
      }

      const report = compareManifests(baseline, current);
      reports.push(report);
      printTourReport(tourId, baseline, current, report, assertOnly);
    }

    printSummary(reports);

    if (outputFile) {
      const output = {
        baseline: baselineName,
        current: currentName,
        generatedAt: new Date().toISOString(),
        reports,
      };
      const { writeFileSync } = await import('node:fs');
      writeFileSync(outputFile, JSON.stringify(output, null, 2));
      console.log(`\nDiff report written to: ${outputFile}`);
    }

    // Exit with error if any assertions changed from pass to fail
    const regressions = reports
      .flatMap((r) => r.assertions)
      .filter((a) => a.baseline && !a.current && a.changed);
    if (regressions.length > 0) {
      console.error(`\n⚠️  ${regressions.length} regression(s) detected!`);
      process.exit(1);
    }
  },
  sections,
  subcommands: new Map(),
};

function printTourReport(
  tourId: string,
  baseline: Manifest,
  current: Manifest,
  report: DiffReport,
  assertOnly: boolean
): void {
  console.log(`\n=== ${tourId} ===`);
  console.log(`Baseline: ${baseline.runId} (${baseline.gitSha.substring(0, 8)})`);
  console.log(`Current:  ${current.runId} (${current.gitSha.substring(0, 8)})`);
  console.log(`Duration Δ: ${report.durationDeltaMs}ms`);

  if (!assertOnly) {
    console.log('\nArtifacts:');
    for (const a of report.artifacts) {
      const status = a.changed ? 'CHANGED' : 'same';
      console.log(
        `  ${a.name}: ${status} (baseline: ${a.baseline ?? 'none'}, current: ${a.current ?? 'none'})`
      );
    }
  }

  console.log('\nAssertions:');
  for (const a of report.assertions) {
    const status = a.changed ? 'CHANGED' : 'same';
    const baselineStr = a.baseline ? 'PASS' : 'FAIL';
    const currentStr = a.current ? 'PASS' : 'FAIL';
    console.log(`  ${a.id}: ${status} (baseline: ${baselineStr}, current: ${currentStr})`);
  }

  if (report.metrics.length > 0) {
    console.log('\nMetrics:');
    for (const m of report.metrics) {
      const status = m.changed ? 'CHANGED' : 'same';
      const baselineStr = m.baseline !== undefined ? m.baseline.toFixed(3) : 'N/A';
      const currentStr = m.current !== undefined ? m.current.toFixed(3) : 'N/A';
      const deltaStr =
        m.delta !== 0 ? (m.delta > 0 ? `+${m.delta.toFixed(3)}` : m.delta.toFixed(3)) : '0';
      console.log(
        `  ${m.name}: ${status} (baseline: ${baselineStr}, current: ${currentStr}, Δ: ${deltaStr})`
      );
    }
  }
}

function printSummary(reports: DiffReport[]): void {
  const totalAssertions = reports.flatMap((r) => r.assertions).length;
  const changedAssertions = reports.flatMap((r) => r.assertions).filter((a) => a.changed).length;
  const totalArtifacts = reports.flatMap((r) => r.artifacts).length;
  const changedArtifacts = reports.flatMap((r) => r.artifacts).filter((a) => a.changed).length;
  const totalMetrics = reports.flatMap((r) => r.metrics).length;
  const changedMetrics = reports.flatMap((r) => r.metrics).filter((m) => m.changed).length;

  console.log('\n=== Summary ===');
  console.log(`Tours compared: ${reports.length}`);
  console.log(`Assertions: ${changedAssertions}/${totalAssertions} changed`);
  console.log(`Artifacts: ${changedArtifacts}/${totalArtifacts} changed`);
  console.log(`Metrics: ${changedMetrics}/${totalMetrics} changed`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { runCLI } = await import('../../lib/cli-utils');
  runCLI(demoDiffModule.main, { sections: demoDiffModule.sections, version: '0.0.0' });
}
