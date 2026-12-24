/**
 * `senars demo record` — Record video tours for demos, regression detection, and self-improvement.
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseFlags } from '@senars/util/cli';
import type { CommandModule } from '../../lib/cli';
import { type HelpSection, runCommandModule, standardSections } from '../../lib/cli-utils';
import { type CliRecordResult, recordCli } from './cli-record';
import {
  collectArtifactHashes,
  convertToMp4,
  copyTraceIfExists,
  hashFile,
  normalizeVideoName,
} from './lib/manifest';
import type {
  Manifest,
  TourDefinition,
  TourExecutionResult,
  TourId,
  VideoMode,
  VideoOnFailure,
  VideoStatus,
} from './lib/types';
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
import { type BrowserControllerOptions as TourControllerOptionsType, runTour } from './tour-controller';
import { getAllTourIds, getTour, TOUR_REGISTRY } from './tours';

const ROOT = getDemoRoot(import.meta.url);

import type { RecordOptions } from './record-types';

export type { RecordOptions } from './record-types';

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

import {
  buildManifest,
  collectMetrics,
  finalizeManifest,
  writeFinalManifest,
} from './record-manifest';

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
    tour,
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

runCommandModule(import.meta.url, demoRecordModule);
