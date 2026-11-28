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
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = resolve(__dirname, '../../../..');

export interface Manifest {
  tourId: string;
  runId: string;
  recordedAt: string;
  durationMs: number;
  resolution: { width: number; height: number };
  fps: number;
  draftMode: boolean;
  gitSha: string;
  artifacts: {
    webm?: string;
    mp4?: string;
    cast?: string;
    trace?: string;
  };
  marks: Array<{
    id: string;
    label: string;
    t: number;
    castT?: number;
    videoT?: number;
  }>;
  steps: Array<{
    id: string;
    label: string;
    durationSec: number;
    action: string;
  }>;
  assertions: Array<{
    id: string;
    pass: boolean;
    details: string;
    severity: string;
  }>;
  metrics?: Record<string, number>;
}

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

function hashFile(filePath: string): string {
  const content = readFileSync(filePath);
  return createHash('sha256').update(content).digest('hex').substring(0, 16);
}

async function collectMetrics(
  tour: import('./tours').TourDefinition,
  uiResult: import('./tour-controller').TourExecutionResult | null,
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

  // CLI recording metrics
  // Note: cliResult not available here, would need to be passed in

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
  const outputDir = options.outputDir ? resolve(options.outputDir) : join(ROOT, '.reports', 'demo-runs', runId);
  const draftMode = options.draft ?? !options.final;

  mkdirSync(outputDir, { recursive: true });

  console.log(`Recording tour: ${tour.name} (${tourId})`);
  console.log(`Output directory: ${outputDir}`);

  const gitSha = await getGitSha();
  const resolution = draftMode ? { width: 854, height: 480 } : tour.resolution;
  const fps = tour.fps;

  // Record CLI (asciicast)
  const cliCastPath = join(outputDir, 'cli.cast');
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

  // Record UI (video + trace)
  let uiResult: TourExecutionResult | null = null;
  const controllerOptions: TourControllerOptions = {
    headless: options.headless ?? true,
    viewport: resolution,
    recordVideo: options.noVideo ? undefined : {
      dir: outputDir,
      size: resolution,
    },
    recordTrace: options.noTrace ? undefined : {
      path: join(outputDir, 'trace.zip'),
      screenshots: true,
      snapshots: true,
    },
    baseUrl: options.baseUrl,
  };

  // Skip UI recording if both video and trace are disabled
  if (!options.noVideo || !options.noTrace) {
    console.log('Recording UI...');
    try {
      uiResult = await runTour(tour, controllerOptions);
      console.log(`UI recording done`);
    } catch (error) {
      console.error(`UI recording failed: ${error}`);
    }
  } else {
    console.log('Skipping UI recording (--no-video --no-trace)');
  }

  // Generate manifest
  const startTime = Date.now();
  const manifest: Manifest = {
    tourId,
    runId,
    recordedAt: new Date().toISOString(),
    durationMs: Math.round((cliResult?.duration ?? 0) * 1000), // Use CLI duration in ms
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
  if (cliResult) {
    manifest.artifacts.cast = hashFile(cliCastPath);
  }
  if (uiResult?.videoPath) {
    manifest.artifacts.webm = hashFile(uiResult.videoPath);
  }
  if (uiResult?.tracePath) {
    manifest.artifacts.trace = hashFile(uiResult.tracePath);
  }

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
  const manifestPath = join(outputDir, 'manifest.json');
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));

  // Copy trace if exists
  if (uiResult?.tracePath && existsSync(uiResult.tracePath)) {
    const destPath = join(outputDir, 'trace.zip');
    if (uiResult.tracePath !== destPath) {
      copyFileSync(uiResult.tracePath, destPath);
    }
  }

  // Convert WebM to MP4 if not draft and ffmpeg available
  if (!draftMode && uiResult?.videoPath && !options.noVideo) {
    try {
      const { execSync } = await import('node:child_process');
      const mp4Path = join(outputDir, 'ui.mp4');
      execSync(`ffmpeg -y -i "${uiResult.videoPath}" -c:v libx264 -crf 23 -preset medium "${mp4Path}"`, { stdio: 'ignore' });
      if (existsSync(mp4Path)) {
        manifest.artifacts.mp4 = hashFile(mp4Path);
      }
    } catch {
      console.warn('ffmpeg not available, skipping MP4 conversion');
    }
  }

  // Update manifest with final duration
  const endTime = Date.now();
  manifest.durationMs = Math.max(manifest.durationMs, endTime - startTime);
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));

  console.log(`Tour ${tourId} recorded successfully`);
  console.log(`Manifest: ${manifestPath}`);

  return manifest;
}

async function recordAllTours(options: RecordOptions): Promise<Manifest[]> {
  const tourIds = options.tour === 'all' ? getAllTourIds() : [options.tour];
  const manifests: Manifest[] = [];

  const baseOutputDir = options.outputDir ? resolve(options.outputDir) : join(ROOT, '.reports', 'demo-runs', `all-${Date.now()}`);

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
  const baselineDir = join(ROOT, '.reports', 'demo-baselines', baselineName);
  const tourIds = tourId === 'all' ? getAllTourIds() : [tourId];

  for (const id of tourIds) {
    const manifest = await recordSingleTour(id, { ...options, outputDir: join(baselineDir, id) });
    // Write baseline metadata
    const metaPath = join(baselineDir, id, 'baseline.json');
    writeFileSync(metaPath, JSON.stringify({
      tourId: id,
      baselineName,
      manifest,
      recordedAt: new Date().toISOString(),
      gitSha: manifest.gitSha,
    }, null, 2));
  }

  // Write baseline index
  const indexPath = join(baselineDir, 'metadata.json');
  writeFileSync(indexPath, JSON.stringify({
    version: baselineName,
    date: new Date().toISOString(),
    gitSha: (await getGitSha()),
    tours: tourIds,
  }, null, 2));

  console.log(`Baseline ${baselineName} saved to ${baselineDir}`);
}

async function compareWithBaseline(tourId: TourId | 'all', baselineName: string, currentName: string, options: RecordOptions): Promise<void> {
  const baselineDir = join(ROOT, '.reports', 'demo-baselines', baselineName);
  const currentDir = join(ROOT, '.reports', 'demo-runs', currentName);

  console.log(`Comparing ${baselineName} vs ${currentName}...`);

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
      '--tour <id>          Tour to record: arcade | repl | observe | dashboard | all (default: all)',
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
    'senars demo record --tour arcade',
    'senars demo record --tour all --baseline v1.0',
    'senars demo record --tour all --compare v1.0',
    'senars demo record --tour repl --final --output ./my-recordings',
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