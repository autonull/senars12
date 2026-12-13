/**
 * Shared demo utilities for recording, diffing, validating, and generating galleries.
 * Consolidates common patterns from demo-bugfix-verify, demo-ci-regression, self-improve-with-demo.
 */

import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hashFile, loadManifest } from '@senars/bin/commands/demo/lib/manifest';
import type { Manifest } from '@senars/bin/commands/demo/lib/types';
import { getAllTourIds } from '@senars/bin/commands/demo/tours';
import { spawn } from 'node:child_process';

/** Result of a spawned command. */
export interface RunCommandResult {
  stdout: string;
  stderr: string;
  code: number;
  error?: string;
}

/** Run a command in `cwd`, capturing output; resolves on close, error, or timeout. */
export function runCommand(
  cmd: string,
  args: string[],
  options: { cwd?: string; env?: Record<string, string>; timeout?: number } = {}
): Promise<RunCommandResult> {
  const root = options.cwd ?? process.cwd();

  return new Promise((resolve) => {
    const child = spawn(cmd, args, {
      cwd: root,
      env: { ...process.env, ...options.env, NODE_NO_WARNINGS: '1' },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let stdout = '';
    let stderr = '';

    child.stdout?.on('data', (data) => {
      stdout += data.toString();
    });
    child.stderr?.on('data', (data) => {
      stderr += data.toString();
    });

    const timeout = options.timeout ?? 300000;
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      resolve({
        stdout,
        stderr: `${stderr}\nTimeout after ${timeout}ms`,
        code: 124,
        error: 'Timeout',
      });
    }, timeout);

    // Signal-killed children close with code null: that is a failure
    // (code 1), never success 0 (S75 audit; mirrors proc/record/spawned).
    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({ stdout, stderr, code: code ?? 1 });
    });

    child.on('error', (err) => {
      clearTimeout(timer);
      resolve({ stdout, stderr, code: 1, error: err.message });
    });
  });
}

export function getScriptRoot(importMetaUrl: string): string {
  const __filename = fileURLToPath(importMetaUrl);
  return resolve(dirname(__filename), '..');
}

export interface DemoTourConfig {
  tour?: string;
  headless?: boolean;
  draft?: boolean;
  baseUrl?: string;
  metrics?: boolean;
  metricsFilter?: string;
  outputDir?: string;
  baseline?: string;
}

export async function recordDemoTour(
  root: string,
  config: DemoTourConfig
): Promise<RunCommandResult> {
  if (!config.tour) throw new Error('tour is required');
  const args = ['senars', 'demo', 'record', '--tour', config.tour];
  if (config.headless !== undefined) args.push(config.headless ? '--headless' : '--no-headless');
  if (config.draft) args.push('--draft');
  if (config.baseUrl) args.push('--base-url', config.baseUrl);
  if (config.metrics) args.push('--metrics');
  if (config.metricsFilter) args.push('--metrics-filter', config.metricsFilter);
  if (config.outputDir) args.push('--output', config.outputDir);
  if (config.baseline) args.push('--baseline', config.baseline);
  return runCommand('pnpm', args, { cwd: root });
}

export async function diffDemoTours(
  root: string,
  baseline: string,
  current: string,
  tour?: string,
  assertOnly?: boolean,
  metrics?: boolean,
  outputFile?: string
): Promise<RunCommandResult> {
  const args = ['senars', 'demo', 'diff', '--baseline', baseline, '--current', current];
  if (tour) args.push('--tour', tour);
  if (assertOnly) args.push('--assert-only');
  if (metrics) args.push('--metrics');
  if (outputFile) args.push('--output', outputFile);
  return runCommand('pnpm', args, { cwd: root });
}

export async function validateDemoArtifacts(
  root: string,
  options: {
    baseline?: string;
    tour?: string;
    checkManifests?: boolean;
    checkAssertions?: boolean;
  } = {}
): Promise<RunCommandResult> {
  const args = ['demo:validate'];
  if (options.baseline) args.push('--baseline', options.baseline);
  if (options.tour) args.push('--tour', options.tour);
  if (options.checkManifests) args.push('--check-manifests');
  if (options.checkAssertions) args.push('--check-assertions');
  return runCommand('pnpm', args, { cwd: root });
}

export async function generateDemoGallery(
  root: string,
  outputDir: string
): Promise<RunCommandResult> {
  return runCommand('pnpm', ['demo:gallery', '--output', outputDir], { cwd: root });
}

export async function recordDemos(
  root: string,
  config: Omit<DemoTourConfig, 'tour'>,
  tours: string[],
  label: string
): Promise<void> {
  console.log(`\n📹 Recording ${label} demos...`);
  for (const tour of tours) {
    console.log(`  Recording ${tour}...`);
    const result = await recordDemoTour(root, { ...config, tour } as DemoTourConfig);
    if (result.code !== 0) {
      throw new Error(`Failed to record ${tour}: ${result.stderr}`);
    }
    console.log(`  ✓ ${tour} recorded`);
  }
}

export interface DiffResult {
  regressions: number;
  warnings: number;
  improvements: number;
  details: Array<{ tour: string; regressions: number; warnings: number; improvements: number }>;
}

export async function runDiff(
  root: string,
  baseline: string,
  current: string,
  tours: string[],
  failOnWarning: boolean = false
): Promise<DiffResult> {
  console.log(`\n🔍 Comparing ${baseline} vs ${current}...`);

  const details: DiffResult['details'] = [];
  let totalRegressions = 0;
  let totalWarnings = 0;
  let totalImprovements = 0;

  for (const tour of tours) {
    console.log(`\n  Diffing ${tour}...`);
    const timestamp = Date.now();
    const outputFile = `/tmp/diff-${tour}-${timestamp}.json`;
    const result = await diffDemoTours(root, baseline, current, tour, false, true, outputFile);
    console.log(result.stdout);
    if (result.stderr) console.error(result.stderr);

    let tourRegressions = 0;
    let tourWarnings = 0;
    let tourImprovements = 0;

    try {
      const diffOutput = readFileSync(outputFile, 'utf-8');
      const diff = JSON.parse(diffOutput);

      for (const report of diff.reports) {
        for (const assertion of report.assertions) {
          if (assertion.changed) {
            if (assertion.baseline === false && assertion.current === true) {
              tourImprovements++;
              console.log(`  🎉 IMPROVEMENT: ${assertion.id} (was FAIL, now PASS)`);
            } else if (assertion.baseline === true && assertion.current === false) {
              tourRegressions++;
              console.log(`  💥 REGRESSION: ${assertion.id} (was PASS, now FAIL)`);
            } else if (assertion.severity === 'warning') {
              tourWarnings++;
              console.log(`  ⚠️  WARNING CHANGE: ${assertion.id}`);
            }
          }
        }
      }
    } catch {
      if (result.code === 1) {
        tourRegressions++;
        console.log(`  ${tour}: regressions detected (exit code 1)`);
      }
    }

    totalRegressions += tourRegressions;
    totalWarnings += tourWarnings;
    totalImprovements += tourImprovements;
    details.push({
      tour,
      regressions: tourRegressions,
      warnings: tourWarnings,
      improvements: tourImprovements,
    });
    console.log(
      `  ${tour}: ${tourRegressions} regression(s), ${tourWarnings} warning(s), ${tourImprovements} improvement(s)`
    );
  }

  return {
    regressions: totalRegressions,
    warnings: totalWarnings,
    improvements: totalImprovements,
    details,
  };
}

export async function validateManifestFile(
  manifestPath: string
): Promise<{ valid: boolean; errors: string[] }> {
  const errors: string[] = [];

  if (!existsSync(manifestPath)) {
    return { valid: false, errors: ['Manifest file does not exist'] };
  }

  let manifest: Manifest;
  try {
    manifest = JSON.parse(readFileSync(manifestPath, 'utf-8'));
  } catch (e) {
    return { valid: false, errors: [`Invalid JSON: ${e}`] };
  }

  const requiredFields = [
    'tourId',
    'runId',
    'recordedAt',
    'durationMs',
    'resolution',
    'fps',
    'draftMode',
    'gitSha',
    'artifacts',
    'marks',
    'steps',
    'assertions',
  ];

  for (const field of requiredFields) {
    if (!(field in manifest)) {
      errors.push(`Missing required field: ${field}`);
    }
  }

  if (manifest.artifacts) {
    for (const [key, hash] of Object.entries(manifest.artifacts)) {
      if (hash) {
        const artifactDir = join(manifestPath, '..');
        const possibleNames = [
          key === 'cast'
            ? 'cli.cast'
            : key === 'webm'
              ? 'ui.webm'
              : key === 'mp4'
                ? 'ui.mp4'
                : 'trace.zip',
        ];
        let found = false;
        for (const name of possibleNames) {
          const filePath = join(artifactDir, name);
          if (existsSync(filePath)) {
            const actualHash = hashFile(filePath);
            if (actualHash !== hash) {
              errors.push(`Hash mismatch for ${key}: expected ${hash}, got ${actualHash}`);
            }
            found = true;
            break;
          }
        }
        if (!found) {
          errors.push(`Artifact file not found for ${key} (hash: ${hash})`);
        }
      }
    }
  }

  if (manifest.assertions) {
    for (const assertion of manifest.assertions) {
      if (!assertion.id) errors.push('Assertion missing id');
      if (typeof assertion.pass !== 'boolean')
        errors.push(`Assertion ${assertion.id}: pass must be boolean`);
      if (!assertion.details) errors.push(`Assertion ${assertion.id}: missing details`);
      if (!['error', 'warning'].includes(assertion.severity)) {
        errors.push(`Assertion ${assertion.id}: invalid severity ${assertion.severity}`);
      }
    }
  }

  return { valid: errors.length === 0, errors };
}

export function findManifests(baseDir: string): string[] {
  const manifests: string[] = [];
  if (!existsSync(baseDir)) return manifests;

  const entries = readdirSync(baseDir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = join(baseDir, entry.name);
    if (entry.isDirectory()) {
      manifests.push(...findManifests(fullPath));
    } else if (entry.name === 'manifest.json') {
      manifests.push(fullPath);
    }
  }
  return manifests;
}

export interface GalleryRun {
  name: string;
  path: string;
  date: Date;
  tours: Record<string, Manifest>;
  type: 'run' | 'baseline';
}

export async function collectRuns(baseDir: string): Promise<GalleryRun[]> {
  const runs: GalleryRun[] = [];
  if (!existsSync(baseDir)) return runs;

  const entries = readdirSync(baseDir, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .sort((a, b) => {
      const aStat = statSync(join(baseDir, a.name));
      const bStat = statSync(join(baseDir, b.name));
      return bStat.mtimeMs - aStat.mtimeMs;
    });

  for (const entry of entries) {
    const runDir = join(baseDir, entry.name);
    const stat = statSync(runDir);

    const tours: Record<string, Manifest> = {};
    for (const tourId of getAllTourIds()) {
      const tourDir = join(runDir, tourId);
      if (existsSync(tourDir)) {
        const manifest = await loadManifest(tourDir);
        if (manifest) {
          tours[tourId] = manifest;
        }
      }
    }

    if (Object.keys(tours).length > 0) {
      runs.push({
        name: entry.name,
        path: runDir,
        date: stat.mtime,
        tours,
        type: baseDir.includes('baseline') ? 'baseline' : 'run',
      });
    }
  }

  return runs;
}

export async function generateGallery(
  runsDir: string,
  baselinesDir: string,
  outputDir: string
): Promise<void> {
  const runs = await collectRuns(runsDir);
  const baselines = await collectRuns(baselinesDir);

  const allRuns = [...runs, ...baselines];

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Senars Demo Gallery</title>
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/asciinema-player@3.6.0/dist/asciinema-player.min.css">
  <style>
    * { box-sizing: border-box; }
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; margin: 0; padding: 20px; background: #f5f5f5; }
    .container { max-width: 1200px; margin: 0 auto; }
    h1 { color: #333; }
    .section { background: white; border-radius: 8px; padding: 20px; margin-bottom: 20px; box-shadow: 0 2px 4px rgba(0,0,0,0.1); }
    .section h2 { margin-top: 0; color: #444; border-bottom: 1px solid #eee; padding-bottom: 10px; }
    .run-card { border: 1px solid #ddd; border-radius: 8px; padding: 16px; margin-bottom: 16px; }
    .run-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; }
    .run-name { font-weight: 600; font-size: 1.1em; }
    .run-meta { color: #666; font-size: 0.9em; }
    .run-type { padding: 2px 8px; border-radius: 4px; font-size: 0.8em; font-weight: 600; }
    .run-type.run { background: #e3f2fd; color: #1976d2; }
    .run-type.baseline { background: #fff3e0; color: #f57c00; }
    .tours-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 12px; }
    .tour-card { border: 1px solid #eee; border-radius: 6px; padding: 12px; }
    .tour-name { font-weight: 600; margin-bottom: 8px; text-transform: capitalize; }
    .tour-artifacts { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 8px; }
    .artifact { padding: 2px 8px; border-radius: 3px; font-size: 0.8em; background: #f5f5f5; }
    .artifact.available { background: #e8f5e9; color: #388e3c; }
    .artifact.missing { background: #ffebee; color: #c62828; }
    .assertions { display: flex; flex-wrap: wrap; gap: 6px; }
    .assertion { padding: 2px 6px; border-radius: 3px; font-size: 0.75em; }
    .assertion.pass { background: #e8f5e9; color: #388e3c; }
    .assertion.fail { background: #ffebee; color: #c62828; }
    .player-container { margin-top: 12px; }
    video { max-width: 100%; border-radius: 4px; background: #000; }
    .no-runs { color: #999; font-style: italic; }
    .timestamp { font-family: monospace; font-size: 0.85em; color: #666; }
  </style>
</head>
<body>
  <div class="container">
    <h1>🎬 Senars Demo Gallery</h1>
    <p class="timestamp">Generated: ${new Date().toISOString()}</p>

    <div class="section">
      <h2>📹 Recorded Runs (${runs.length})</h2>
      ${runs.length === 0 ? '<p class="no-runs">No recorded runs found. Run <code>pnpm senars demo record --tour all</code> to create some.</p>' : ''}
      ${runs
        .map(
          (run) => `
        <div class="run-card">
          <div class="run-header">
            <span class="run-name">${run.name}</span>
            <span class="run-type run">Run</span>
          </div>
          <div class="run-meta">Recorded: ${run.date.toISOString().replace('T', ' ').split('.')[0]}</div>
          <div class="tours-grid">
            ${Object.entries(run.tours)
              .map(
                ([tourId, manifest]) => `
              <div class="tour-card">
                <div class="tour-name">${tourId}</div>
                <div class="tour-artifacts">
                  ${(['cast', 'webm', 'mp4', 'trace'] as const)
                    .map(
                      (a) => `
                    <span class="artifact ${manifest.artifacts[a] ? 'available' : 'missing'}">${a}: ${manifest.artifacts[a] ? '✓' : '✗'}</span>
                  `
                    )
                    .join('')}
                </div>
                <div class="assertions">
                  ${manifest.assertions
                    .map(
                      (a) => `
                    <span class="assertion ${a.pass ? 'pass' : 'fail'}">${a.id}: ${a.pass ? '✓' : '✗'}</span>
                  `
                    )
                    .join('')}
                </div>
                ${
                  manifest.artifacts.cast
                    ? `
                  <div class="player-container">
                    <asciinema-player src="../.reports/demo-runs/${run.name}/${tourId}/cli.cast" cols="120" rows="40" preload></asciinema-player>
                  </div>
                `
                    : ''
                }
                ${
                  manifest.artifacts.mp4
                    ? `
                  <div class="player-container">
                    <video controls src="../.reports/demo-runs/${run.name}/${tourId}/ui.mp4"></video>
                  </div>
                `
                    : manifest.artifacts.webm
                      ? `
                  <div class="player-container">
                    <video controls src="../.reports/demo-runs/${run.name}/${tourId}/ui.webm"></video>
                  </div>
                `
                      : ''
                }
              </div>
            `
              )
              .join('')}
          </div>
        </div>
      `
        )
        .join('')}
    </div>

    <div class="section">
      <h2>📌 Baselines (${baselines.length})</h2>
      ${baselines.length === 0 ? '<p class="no-runs">No baselines found. Run <code>pnpm senars demo record --tour all --baseline v1.0</code> to create a baseline.</p>' : ''}
      ${baselines
        .map(
          (run) => `
        <div class="run-card">
          <div class="run-header">
            <span class="run-name">${run.name}</span>
            <span class="run-type baseline">Baseline</span>
          </div>
          <div class="run-meta">Recorded: ${run.date.toISOString().replace('T', ' ').split('.')[0]}</div>
          <div class="tours-grid">
            ${Object.entries(run.tours)
              .map(
                ([tourId, manifest]) => `
              <div class="tour-card">
                <div class="tour-name">${tourId}</div>
                <div class="tour-artifacts">
                  ${(['cast', 'webm', 'mp4', 'trace'] as const)
                    .map(
                      (a) => `
                    <span class="artifact ${manifest.artifacts[a] ? 'available' : 'missing'}">${a}: ${manifest.artifacts[a] ? '✓' : '✗'}</span>
                  `
                    )
                    .join('')}
                </div>
                <div class="assertions">
                  ${manifest.assertions
                    .map(
                      (a) => `
                    <span class="assertion ${a.pass ? 'pass' : 'fail'}">${a.id}: ${a.pass ? '✓' : '✗'}</span>
                  `
                    )
                    .join('')}
                </div>
                ${
                  manifest.artifacts.cast
                    ? `
                  <div class="player-container">
                    <asciinema-player src="../.reports/demo-baselines/${run.name}/${tourId}/cli.cast" cols="120" rows="40" preload></asciinema-player>
                  </div>
                `
                    : ''
                }
                ${
                  manifest.artifacts.mp4
                    ? `
                  <div class="player-container">
                    <video controls src="../.reports/demo-baselines/${run.name}/${tourId}/ui.mp4"></video>
                  </div>
                `
                    : manifest.artifacts.webm
                      ? `
                  <div class="player-container">
                    <video controls src="../.reports/demo-baselines/${run.name}/${tourId}/ui.webm"></video>
                  </div>
                `
                      : ''
                }
              </div>
            `
              )
              .join('')}
          </div>
        </div>
      `
        )
        .join('')}
    </div>
  </div>

  <script src="https://cdn.jsdelivr.net/npm/asciinema-player@3.6.0/dist/asciinema-player.min.js"></script>
</body>
</html>`;

  mkdirSync(outputDir, { recursive: true });
  writeFileSync(join(outputDir, 'index.html'), html);
  console.log(`Gallery generated at ${join(outputDir, 'index.html')}`);
}
