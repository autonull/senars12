/**
 * `senars demo record` — Record video tours for demos, regression detection, and self-improvement.
 */

import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseFlags } from '@senars/util/cli';
import type { CommandModule } from '../../lib/cli';
import { type HelpSection, standardSections } from '../../lib/cli-utils';
import { runEntrypoint } from '../../lib/fatal-error';
import { type CliRecordOptions, type CliRecordResult, recordCli } from './cli-record';
import {
  collectArtifactHashes,
  convertToMp4,
  copyTraceIfExists,
  hashFile,
  type Manifest,
  normalizeVideoName,
  writeManifest,
} from './lib/manifest';
import {
  getBaselineIndexPath,
  getBaselineMetaPath,
  getCastPath,
  getDemoBaselinesDir,
  getDemoRoot,
  getDemoRunsDir,
  getManifestPath,
  getTourBaselineDir,
  getTourRunDir,
  getTracePath,
} from './lib/paths';
import type { TourControllerOptions as TourControllerOptionsType } from './tour-controller';
import {
  runTour,
  type TourControllerOptions,
  type TourExecutionResult,
  type VideoMode,
  type VideoOnFailure,
} from './tour-controller';
import { getAllTourIds, getTour, TOUR_REGISTRY, type TourDefinition, type TourId } from './tours';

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
  videoMode?: VideoMode;
  videoOnFailure?: VideoOnFailure;
  waitForCanvas?: boolean;
  reuseExistingServer?: boolean;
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

async function recordCliCast(
  tour: TourDefinition,
  outputDir: string,
  draftMode: boolean
): Promise<CliRecordResult | null> {
  if (!tour.cliCommand) return null;

  const cliCastPath = getCastPath(outputDir);
  const resolution = draftMode ? { width: 854, height: 480 } : { width: 120, height: 40 };

  try {
    const result = await recordCli({
      command: 'pnpm',
      args: tour.cliCommand.replace('pnpm ', '').split(' '),
      outputPath: cliCastPath,
      width: resolution.width,
      height: resolution.height,
      title: `${tour.name} - CLI Recording`,
    });
    console.log(`CLI recording done: ${result.duration.toFixed(1)}s, ${result.eventCount} events`);
    return result;
  } catch (error) {
    console.error(`CLI recording failed: ${error}`);
    return null;
  }
}

async function recordUi(
  tour: TourDefinition,
  options: RecordOptions,
  outputDir: string
): Promise<TourExecutionResult | null> {
  const hasUIUrl = tour.uiUrl && tour.uiUrl.length > 0;
  const shouldRecordUI = hasUIUrl && (!options.noVideo || !options.noTrace);

  if (!shouldRecordUI) {
    if (hasUIUrl) console.log('Skipping UI recording (--no-video --no-trace)');
    else console.log('Skipping UI recording (no uiUrl defined for this tour)');
    return null;
  }

  console.log('Recording UI...');
  const resolution =
    (options.draft ?? !options.final) ? { width: 854, height: 480 } : tour.resolution;
  const controllerOptions: TourControllerOptionsType = {
    headless: options.headless ?? true,
    viewport: resolution,
    recordVideo: options.noVideo ? undefined : { dir: outputDir, size: resolution },
    recordTrace: options.noTrace
      ? undefined
      : { path: getTracePath(outputDir), screenshots: true, snapshots: true },
    baseUrl: options.baseUrl,
    autoStartUI: !options.baseUrl && hasUIUrl,
    uiPort: 0,
    videoMode: options.videoMode,
    videoOnFailure: options.videoOnFailure,
    waitForCanvas: options.waitForCanvas,
    reuseExistingServer: options.reuseExistingServer,
  };

  try {
    const result = await runTour(tour, controllerOptions);
    console.log('UI recording done');
    return result;
  } catch (error) {
    console.error(`UI recording failed: ${error}`);
    return null;
  }
}

function buildManifest(
  tour: TourDefinition,
  runId: string,
  cliResult: CliRecordResult | null,
  uiResult: TourExecutionResult | null,
  options: RecordOptions,
  draftMode: boolean,
  gitSha: string,
  resolution: { width: number; height: number }
): Manifest {
  const hasUIUrl = tour.uiUrl && tour.uiUrl.length > 0;
  const shouldRecordUI = hasUIUrl && (!options.noVideo || !options.noTrace);

  let videoStatus: VideoStatus | undefined;
  if (!shouldRecordUI) {
    videoStatus = 'skipped';
  } else if (!uiResult) {
    videoStatus = 'failed';
  } else {
    videoStatus = uiResult.videoStatus;
  }

  const manifest: Manifest = {
    tourId: tour.id,
    runId,
    recordedAt: new Date().toISOString(),
    durationMs: Math.round((cliResult?.duration ?? 0) * 1000),
    resolution,
    fps: tour.fps,
    draftMode,
    gitSha,
    artifacts: {},
    marks:
      uiResult?.marks.map((m) => ({
        id: m.id,
        label: m.label,
        t: m.timestamp,
        castT: m.castTime,
        videoT: m.videoTime,
      })) ?? [],
    steps: tour.steps.map((s) => ({
      id: s.id,
      label: s.label,
      durationSec: s.durationSec,
      action: s.action,
    })),
    assertions: [],
    videoStatus,
    videoMode: options.videoMode,
  };

  return manifest;
}

async function finalizeManifest(
  manifest: Manifest,
  cliCastPath: string,
  uiResult: TourExecutionResult | null,
  outputDir: string,
  options: RecordOptions,
  draftMode: boolean
): Promise<Manifest> {
  const updated = collectArtifactHashes(
    manifest,
    cliCastPath,
    uiResult?.videoPath,
    uiResult?.tracePath
  );

  if (uiResult) {
    for (const assertion of TOUR_REGISTRY[manifest.tourId as keyof typeof TOUR_REGISTRY]
      ?.assertions ?? []) {
      const result = uiResult.assertionResults[assertion.id];
      updated.assertions.push({
        id: assertion.id,
        pass: result?.pass ?? false,
        details: result?.details ?? 'Not evaluated',
        severity: assertion.severity,
      });
    }
  }

  if (options.metrics) {
    updated.metrics = await collectMetrics(tour, uiResult, options.metricsFilter);
  }

  copyTraceIfExists(uiResult?.tracePath ?? '', outputDir);

  if (!draftMode && uiResult?.videoPath && !options.noVideo) {
    const mp4Path = await convertToMp4(uiResult.videoPath, outputDir, draftMode);
    if (mp4Path) {
      updated.artifacts.mp4 = hashFile(mp4Path);
    }
  }

  return updated;
}

async function writeFinalManifest(manifest: Manifest, outputDir: string): Promise<void> {
  const manifestPath = getManifestPath(outputDir);
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
  console.log(`Manifest: ${manifestPath}`);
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
      const probe = execSync(
        `ffprobe -v error -show_entries format=duration,bit_rate -of csv=p=0 "${uiResult.videoPath}"`,
        { encoding: 'utf-8' }
      ).trim();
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
    metrics.assertions_passed = results.filter((r) => r.pass).length;
    metrics.assertions_failed = results.filter((r) => !r.pass).length;
    metrics.assertion_pass_rate =
      results.length > 0 ? results.filter((r) => r.pass).length / results.length : 0;
  }

  // Console/JS error metrics
  metrics.console_errors = uiResult?.consoleErrors.length ?? 0;
  metrics.js_errors = uiResult?.jsErrors.length ?? 0;

  // Filter metrics if requested
  if (filter) {
    const filterKeys = filter.split(',').map((k) => k.trim());
    const filtered: Record<string, number> = {};
    for (const key of filterKeys) {
      if (key in metrics) filtered[key] = metrics[key];
    }
    return filtered;
  }

  return metrics;
}

async function recordSingleTour(tourId: TourId, options: RecordOptions): Promise<Manifest> {
  const tour = getTour(tourId);
  const runId = generateRunId(tourId);
  const outputDir = options.outputDir
    ? resolve(options.outputDir)
    : getTourRunDir(ROOT, runId, tourId);
  const draftMode = options.draft ?? !options.final;

  mkdirSync(outputDir, { recursive: true });

  console.log(`Recording tour: ${tour.name} (${tourId})`);
  console.log(`Output directory: ${outputDir}`);

  const gitSha = await getGitSha();
  const resolution = draftMode ? { width: 854, height: 480 } : tour.resolution;
  const cliCastPath = getCastPath(outputDir);

  const [cliResult, uiResult] = await Promise.all([
    recordCliCast(tour, outputDir, draftMode),
    recordUi(tour, options, outputDir),
  ]);

  if (uiResult) uiResult.videoPath = normalizeVideoName(uiResult.videoPath, outputDir);

  const manifest = buildManifest(
    tour,
    runId,
    cliResult,
    uiResult,
    options,
    draftMode,
    gitSha,
    resolution
  );
  const finalManifest = await finalizeManifest(
    manifest,
    cliCastPath,
    uiResult,
    outputDir,
    options,
    draftMode
  );
  await writeFinalManifest(finalManifest, outputDir);

  console.log(`Tour ${tourId} recorded successfully`);

  return finalManifest;
}

async function recordAllTours(options: RecordOptions): Promise<Manifest[]> {
  const tourIds = options.tour === 'all' ? getAllTourIds() : [options.tour];
  const manifests: Manifest[] = [];

  const baseOutputDir = options.outputDir
    ? resolve(options.outputDir)
    : join(getDemoRunsDir(ROOT), `all-${Date.now()}`);

  for (const tourId of tourIds) {
    try {
      const manifest = await recordSingleTour(tourId, {
        ...options,
        outputDir: join(baseOutputDir, tourId),
      });
      manifests.push(manifest);
    } catch (error) {
      console.error(`Failed to record tour ${tourId}: ${error}`);
    }
  }

  return manifests;
}

async function recordBaseline(
  tourId: TourId | 'all',
  baselineName: string,
  options: RecordOptions
): Promise<void> {
  const baselineDir = getDemoBaselinesDir(ROOT);
  const tourIds = tourId === 'all' ? getAllTourIds() : [tourId];

  for (const id of tourIds) {
    const tourDir = getTourBaselineDir(ROOT, baselineName, id);
    const manifest = await recordSingleTour(id, { ...options, outputDir: tourDir });

    // Write baseline metadata
    const metaPath = getBaselineMetaPath(tourDir);
    writeFileSync(
      metaPath,
      JSON.stringify(
        {
          tourId: id,
          baselineName,
          manifest,
          recordedAt: new Date().toISOString(),
          gitSha: manifest.gitSha,
        },
        null,
        2
      )
    );
  }

  // Write baseline index
  const indexPath = getBaselineIndexPath(join(getDemoBaselinesDir(ROOT), baselineName));
  writeFileSync(
    indexPath,
    JSON.stringify(
      {
        version: baselineName,
        date: new Date().toISOString(),
        gitSha: await getGitSha(),
        tours: tourIds,
      },
      null,
      2
    )
  );

  console.log(`Baseline ${baselineName} saved to ${join(getDemoBaselinesDir(ROOT), baselineName)}`);
}

async function compareWithBaseline(
  tourId: TourId | 'all',
  baselineName: string,
  currentName: string,
  options: RecordOptions
): Promise<void> {
  const { demoDiffModule } = await import('./diff');
  const { runCLI } = await import('../../lib/cli-utils');

  // Run the diff command programmatically
  process.argv = [
    'senars',
    'demo',
    'diff',
    '--baseline',
    baselineName,
    '--current',
    currentName,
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
      '--headed             Run browser in headed mode (shows UI)',
      '--video-mode <mode>  Video mode: on | off | retain-on-failure (default: on)',
      '--video-on-failure <behavior>  On video failure: error | warn | ignore (default: warn)',
      '--wait-for-canvas    Wait for WebGL canvas before recording (default: true)',
      '--reuse-server       Reuse existing UI server on port 5173',
    ],
  },
  standardSections.examples([
    'senars demo record --tour imagine',
    'senars demo record --tour all --baseline v1.0',
    'senars demo record --tour all --compare v1.0',
    'senars demo record --tour observe --final --output ./my-recordings',
    'senars demo record --tour observe --headed --video-mode on',
    'senars demo record --tour observe --video-on-failure error --wait-for-canvas',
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
      headless: !has('--headed'),
      noVideo: has('--no-video'),
      noTrace: has('--no-trace'),
      baseUrl: str('--base-url'),
      metrics: has('--metrics'),
      metricsFilter: str('--metrics-filter'),
      videoMode: (str('--video-mode') as VideoMode) ?? 'on',
      videoOnFailure: (str('--video-on-failure') as VideoOnFailure) ?? 'warn',
      waitForCanvas: !has('--no-wait-for-canvas'),
      reuseExistingServer: has('--reuse-server'),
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
