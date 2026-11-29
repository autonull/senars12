/**
 * `senars demo record` — Record video tours for demos, regression detection, and self-improvement.
 */

import { runEntrypoint } from '../../lib/fatal-error';
import { standardSections, type HelpSection } from '../../lib/cli-utils';
import type { CommandModule } from '../../lib/cli';
import { parseFlags } from '@senars/util/cli';
import { recordCli, type CliRecordOptions, type CliRecordResult } from './cli-record';
import { runTour, type TourExecutionResult, type TourControllerOptions } from './tour-controller';
import { TOUR_REGISTRY, getTour, getAllTourIds, type TourDefinition, type TourId } from './tours';
import { writeFileSync, mkdirSync, existsSync, readFileSync, copyFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { getDemoRoot } from './lib/paths';
import { getDemoRunsDir, getDemoBaselinesDir, getTourRunDir, getTourBaselineDir, getManifestPath, getCastPath, getTracePath, getBaselineMetaPath, getBaselineIndexPath } from './lib/paths';
import { type Manifest, hashFile, writeManifest, copyTraceIfExists, collectArtifactHashes, convertToMp4 } from './lib/manifest';
import type { TourControllerOptions as TourControllerOptionsType } from './tour-controller';

const ROOT = getDemoRoot(import.meta.url);

export interface RecordOptions {
  tour: TourId | 'all';
  baseline?: string;
  compare?: string;
  outputDir?: string;
  draft?: boolean;
  final?: boolean;
  headless?: boolean;
  noVideo?: boolean;
  noTrace?: boolean;
  baseUrl?: string;
  metrics?: boolean;
  metricsFilter?: string;
}

async function getGitSha(): Promise<string> {
  try {
    const { execSync } = await import('node:child_process');
    return execSync('git rev-parse HEAD', { cwd: ROOT, encoding: 'utf-8' }).trim();
  } catch {
    return 'unknown';
  }
}

function generateRunId(tourId: string): string {
  return `${tourId}-${Date.now()}`;
}

async function collectMetrics(
  tour: TourDefinition,
  uiResult: TourExecutionResult | null,
  filter?: string
): Promise<Record<string, number>> {
  const metrics: Record<string, number> = {};

  // Duration metrics
  if (uiResult?.marks.length) {
    const startMark = uiResult.marks[0];
    const endMark = uiResult.marks[uiResult.marks.length - 1];
    metrics.duration_ms = endMark.timestamp - startMark.timestamp;
    metrics.duration_sec = metrics.duration_ms / 1000;
  }

  // Video metrics
  if (uiResult?.videoPath) {
    try {
      const { execSync } = await import('node:child_process');
      const probe = execSync(`ffprobe -v error -show_entries format=duration,bit_rate -of csv=p=0 "${uiResult.videoPath}"`, { encoding: 'utf-8' }).trim();
      const [duration, bitrate] = probe.split(',');
      metrics.video_duration_sec = parseFloat(duration) || 0;
      metrics.video_bitrate_kbps = parseInt(bitrate, 10) / 1000 || 0;
    } catch {
      // ffprobe not available
    }
  }

  // Assertion metrics
  if (uiResult?.assertionResults) {
    const results = Object.values(uiResult.assertionResults);
    metrics.assertions_total = results.length;
    metrics.assertions_passed = results.filter(r => r.pass).length;
    metrics.assertions_failed = results.filter(r => !r.pass).length;
    metrics.assertion_pass_rate = results.length > 0 ? results.filter(r => r.pass).length / results.length : 0;
  }

  // Console/JS error metrics
  metrics.console_errors = uiResult?.consoleErrors.length ?? 0;
  metrics.js_errors = uiResult?.jsErrors.length ?? 0;

  // Filter metrics if requested
  if (filter) {
    const filterKeys = filter.split(',').map(k => k.trim());
    const filtered: Record<string, number> = {};
    for (const key of filterKeys) {
      if (key in metrics) filtered[key] = metrics[key];
    }
    return filtered;
  }

  return metrics;
}

async function recordSingleTour(
  tourId: TourId,
  options: RecordOptions
): Promise<Manifest> {
  const tour = getTour(tourId);
  const runId = generateRunId(tourId);
  const outputDir = options.outputDir ? resolve(options.outputDir) : getTourRunDir(ROOT, runId, tourId);
  const draftMode = options.draft ?? !options.final;

  mkdirSync(outputDir, { recursive: true });

  console.log(`Recording tour: ${tour.name} (${tourId})`);
  console.log(`Output directory: ${outputDir}`);

  const gitSha = await getGitSha();
  const resolution = draftMode ? { width: 854, height: 480 } : tour.resolution;
  const fps = tour.fps;

  // Record CLI (asciicast)
  const cliCastPath = getCastPath(outputDir);
  let cliResult: CliRecordResult | null = null;

  if (tour.cliCommand) {
    console.log('Recording CLI...');
    try {
      cliResult = await recordCli({
        command: 'pnpm',
        args: tour.cliCommand.replace('pnpm ', '').split(' '),
        outputPath: cliCastPath,
        width: 120,
        height: 40,
        title: `${tour.name} - CLI Recording`,
      });
      console.log(`CLI recording done: ${cliResult.duration.toFixed(1)}s, ${cliResult.eventCount} events`);
    } catch (error) {
      console.error(`CLI recording failed: ${error}`);
    }
  }

  // Record UI (video + trace) - only for tours with uiUrl or auto-start capability
  let uiResult: TourExecutionResult | null = null;
  const hasUIUrl = tour.uiUrl && tour.uiUrl.length > 0;
  const shouldRecordUI = hasUIUrl && (!options.noVideo || !options.noTrace);

  if (shouldRecordUI) {
    console.log('Recording UI...');
    const controllerOptions: TourControllerOptionsType = {
      headless: options.headless ?? true,
      viewport: resolution,
      recordVideo: options.noVideo ? undefined : {
        dir: outputDir,
        size: resolution,
      },
      recordTrace: options.noTrace ? undefined : {
        path: getTracePath(outputDir),
        screenshots: true,
        snapshots: true,
      },
      baseUrl: options.baseUrl,
      // Auto-start UI server if no baseUrl provided and tour has uiUrl
      autoStartUI: !options.baseUrl && hasUIUrl,
      uiPort: 0, // Use random available port
    };
    try {
      uiResult = await runTour(tour, controllerOptions);
      console.log(`UI recording done`);
    } catch (error) {
      console.error(`UI recording failed: ${error}`);
    }
  } else if (hasUIUrl && (options.noVideo && options.noTrace)) {
    console.log('Skipping UI recording (--no-video --no-trace)');
  } else {
    console.log('Skipping UI recording (no uiUrl defined for this tour)');
  }

  // Generate manifest
  const startTime = Date.now();
  const manifest: Manifest = {
    tourId,
    runId,
    recordedAt: new Date().toISOString(),
    durationMs: Math.round((cliResult?.duration ?? 0) * 1000),
    resolution,
    fps,
    draftMode,
    gitSha,
    artifacts: {},
    marks: uiResult?.marks.map(m => ({
      id: m.id,
      label: m.label,
      t: m.timestamp,
      castT: m.castTime,
      videoT: m.videoTime,
    })) ?? [],
    steps: tour.steps.map(s => ({
      id: s.id,
      label: s.label,
      durationSec: s.durationSec,
      action: s.action,
    })),
    assertions: [],
  };

  // Add artifact hashes
  const updatedManifest = collectArtifactHashes(manifest, cliCastPath, uiResult?.videoPath, uiResult?.tracePath);
  manifest.artifacts = updatedManifest.artifacts;

  // Add assertion results
  if (uiResult) {
    for (const assertion of tour.assertions) {
      const result = uiResult.assertionResults[assertion.id];
      manifest.assertions.push({
        id: assertion.id,
        pass: result?.pass ?? false,
        details: result?.details ?? 'Not evaluated',
        severity: assertion.severity,
      });
    }
  }

  // Collect performance metrics
  if (options.metrics) {
    manifest.metrics = await collectMetrics(tour, uiResult, options.metricsFilter);
  }

  // Write manifest
  writeManifest(outputDir, manifest);

  // Copy trace if exists
  copyTraceIfExists(uiResult?.tracePath ?? '', outputDir);

  // Convert WebM to MP4 if not draft and ffmpeg available
  if (!draftMode && uiResult?.videoPath && !options.noVideo) {
    const mp4Path = await convertToMp4(uiResult.videoPath, outputDir, draftMode);
    if (mp4Path) {
      manifest.artifacts.mp4 = hashFile(mp4Path);
    }
  }

  // Update manifest with final duration
  const endTime = Date.now();
  manifest.durationMs = Math.max(manifest.durationMs, endTime - startTime);
  writeManifest(outputDir, manifest);

  console.log(`Tour ${tourId} recorded successfully`);
  console.log(`Manifest: ${getManifestPath(outputDir)}`);

  return manifest;
}

async function recordAllTours(options: RecordOptions): Promise<Manifest[]> {
  const tourIds = options.tour === 'all' ? getAllTourIds() : [options.tour];
  const manifests: Manifest[] = [];

  const baseOutputDir = options.outputDir ? resolve(options.outputDir) : join(getDemoRunsDir(ROOT), `all-${Date.now()}`);

  for (const tourId of tourIds) {
    try {
      const manifest = await recordSingleTour(tourId, { ...options, outputDir: join(baseOutputDir, tourId) });
      manifests.push(manifest);
    } catch (error) {
      console.error(`Failed to record tour ${tourId}: ${error}`);
    }
  }

  return manifests;
}

async function recordBaseline(tourId: TourId | 'all', baselineName: string, options: RecordOptions): Promise<void> {
  const baselineDir = getDemoBaselinesDir(ROOT);
  const tourIds = tourId === 'all' ? getAllTourIds() : [tourId];

  for (const id of tourIds) {
    const tourDir = getTourBaselineDir(ROOT, baselineName, id);
    const manifest = await recordSingleTour(id, { ...options, outputDir: tourDir });

    // Write baseline metadata
    const metaPath = getBaselineMetaPath(tourDir);
    writeFileSync(metaPath, JSON.stringify({
      tourId: id,
      baselineName,
      manifest,
      recordedAt: new Date().toISOString(),
      gitSha: manifest.gitSha,
    }, null, 2));
  }

  // Write baseline index
  const indexPath = getBaselineIndexPath(join(getDemoBaselinesDir(ROOT), baselineName));
  writeFileSync(indexPath, JSON.stringify({
    version: baselineName,
    date: new Date().toISOString(),
    gitSha: (await getGitSha()),
    tours: tourIds,
  }, null, 2));

  console.log(`Baseline ${baselineName} saved to ${join(getDemoBaselinesDir(ROOT), baselineName)}`);
}

async function compareWithBaseline(tourId: TourId | 'all', baselineName: string, currentName: string, options: RecordOptions): Promise<void> {
  const { demoDiffModule } = await import('./diff');
  const { runCLI } = await import('../../lib/cli-utils');

  // Run the diff command programmatically
  process.argv = [
    'senars', 'demo', 'diff',
    '--baseline', baselineName,
    '--current', currentName,
    ...(tourId !== 'all' ? ['--tour', tourId] : []),
  ];

  await runCLI(demoDiffModule.main, { sections: demoDiffModule.sections, version: '0.0.0' });
}

const sections: HelpSection[] = [
  standardSections.usage('senars demo record', 'Record video tours'),
  {
    title: 'Options',
    lines: [
      '--tour <id>          Tour to record: imagine | induction | contradiction | drift | observe | all (default: all)',
      '--baseline <name>    Save as baseline with given name',
      '--compare <name>     Compare with baseline',
      '--output <dir>       Output directory (default: .reports/demo-runs/<runId>)',
      '--draft              Draft mode: lower resolution, faster (default: true)',
      '--final              Final mode: full resolution, CRF 23',
      '--headless           Run browser headless (default: true)',
      '--no-video           Skip video recording',
      '--no-trace           Skip trace recording',
      '--base-url <url>     Base URL for UI (e.g., http://localhost:3000)',
      '--metrics            Collect performance metrics',
      '--metrics-filter <csv>  Comma-separated metric keys to include',
    ],
  },
  standardSections.examples([
    'senars demo record --tour imagine',
    'senars demo record --tour all --baseline v1.0',
    'senars demo record --tour all --compare v1.0',
    'senars demo record --tour observe --final --output ./my-recordings',
  ]),
];

export const demoRecordModule: CommandModule = {
  main: async () => {
    const { has, str, list } = parseFlags();

    const options: RecordOptions = {
      tour: (str('--tour') as TourId | 'all') ?? 'all',
      baseline: str('--baseline'),
      compare: str('--compare'),
      outputDir: str('--output'),
      draft: has('--draft'),
      final: has('--final'),
      headless: !has('--no-headless'),
      noVideo: has('--no-video'),
      noTrace: has('--no-trace'),
      baseUrl: str('--base-url'),
      metrics: has('--metrics'),
      metricsFilter: str('--metrics-filter'),
    };

    if (options.baseline) {
      await recordBaseline(options.tour, options.baseline, options);
    } else if (options.compare) {
      await compareWithBaseline(options.tour, options.compare, options.compare, options);
    } else {
      await recordAllTours(options);
    }
  },
  sections,
  subcommands: new Map(),
};

if (import.meta.url === `file://${process.argv[1]}`) {
  const { runCLI } = await import('../../lib/cli-utils');
  runCLI(demoRecordModule.main, { sections: demoRecordModule.sections, version: '0.0.0' });
}