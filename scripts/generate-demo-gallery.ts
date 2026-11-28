#!/usr/bin/env tsx
/**
 * Generate demo gallery HTML from recorded tours.
 *
 * Creates a static HTML page with embedded asciinema-player for CLI recordings
 * and video elements for UI recordings.
 */

import { readFileSync, existsSync, readdirSync, writeFileSync, mkdirSync, copyFileSync, statSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseFlags } from '@senars/util/cli';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = resolve(__dirname, '..');

interface Manifest {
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
}

function findManifest(dir: string): string | null {
  const entries = readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      const found = findManifest(fullPath);
      if (found) return found;
    } else if (entry.name === 'manifest.json') {
      return fullPath;
    }
  }
  return null;
}

function loadManifest(dir: string): Manifest | null {
  const manifestPath = findManifest(dir);
  if (!manifestPath || !existsSync(manifestPath)) return null;
  return JSON.parse(readFileSync(manifestPath, 'utf-8')) as Manifest;
}

interface GalleryRun {
  name: string;
  path: string;
  date: Date;
  tours: Record<string, Manifest>;
}

function collectRuns(baseDir: string, label: string): GalleryRun[] {
  const runs: GalleryRun[] = [];

  if (!existsSync(baseDir)) return runs;

  const entries = readdirSync(baseDir, { withFileTypes: true })
    .filter(e => e.isDirectory())
    .sort((a, b) => {
      const aStat = statSync(join(baseDir, a.name));
      const bStat = statSync(join(baseDir, b.name));
      return bStat.mtimeMs - aStat.mtimeMs;
    });

  for (const entry of entries) {
    const runDir = join(baseDir, entry.name);
    const stat = statSync(runDir);

    const tours: Record<string, Manifest> = {};
    for (const tourId of ['arcade', 'repl', 'observe', 'dashboard']) {
      const tourDir = join(runDir, tourId);
      if (existsSync(tourDir)) {
        const manifest = loadManifest(tourDir);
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
      });
    }
  }

  return runs;
}

function generateGallery(runsDir: string, baselinesDir: string, outputDir: string): void {
  const runs = collectRuns(runsDir, 'runs');
  const baselines = collectRuns(baselinesDir, 'baselines');

  const allRuns = [
    ...runs.map(r => ({ ...r, type: 'run' as const })),
    ...baselines.map(r => ({ ...r, type: 'baseline' as const })),
  ];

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
      ${runs.map(run => `
        <div class="run-card">
          <div class="run-header">
            <span class="run-name">${run.name}</span>
            <span class="run-type run">Run</span>
          </div>
          <div class="run-meta">Recorded: ${run.date.toISOString().replace('T', ' ').split('.')[0]}</div>
          <div class="tours-grid">
            ${Object.entries(run.tours).map(([tourId, manifest]) => `
              <div class="tour-card">
                <div class="tour-name">${tourId}</div>
                <div class="tour-artifacts">
                  ${(['cast', 'webm', 'mp4', 'trace'] as const).map(a => `
                    <span class="artifact ${manifest.artifacts[a] ? 'available' : 'missing'}">${a}: ${manifest.artifacts[a] ? '✓' : '✗'}</span>
                  `).join('')}
                </div>
                <div class="assertions">
                  ${manifest.assertions.map(a => `
                    <span class="assertion ${a.pass ? 'pass' : 'fail'}">${a.id}: ${a.pass ? '✓' : '✗'}</span>
                  `).join('')}
                </div>
                ${manifest.artifacts.cast ? `
                  <div class="player-container">
                    <asciinema-player src="../.reports/demo-runs/${run.name}/${tourId}/cli.cast" cols="120" rows="40" preload></asciinema-player>
                  </div>
                ` : ''}
                ${manifest.artifacts.mp4 ? `
                  <div class="player-container">
                    <video controls src="../.reports/demo-runs/${run.name}/${tourId}/ui.mp4"></video>
                  </div>
                ` : manifest.artifacts.webm ? `
                  <div class="player-container">
                    <video controls src="../.reports/demo-runs/${run.name}/${tourId}/ui.webm"></video>
                  </div>
                ` : ''}
              </div>
            `).join('')}
          </div>
        </div>
      `).join('')}
    </div>

    <div class="section">
      <h2>📌 Baselines (${baselines.length})</h2>
      ${baselines.length === 0 ? '<p class="no-runs">No baselines found. Run <code>pnpm senars demo record --tour all --baseline v1.0</code> to create a baseline.</p>' : ''}
      ${baselines.map(run => `
        <div class="run-card">
          <div class="run-header">
            <span class="run-name">${run.name}</span>
            <span class="run-type baseline">Baseline</span>
          </div>
          <div class="run-meta">Recorded: ${run.date.toISOString().replace('T', ' ').split('.')[0]}</div>
          <div class="tours-grid">
            ${Object.entries(run.tours).map(([tourId, manifest]) => `
              <div class="tour-card">
                <div class="tour-name">${tourId}</div>
                <div class="tour-artifacts">
                  ${(['cast', 'webm', 'mp4', 'trace'] as const).map(a => `
                    <span class="artifact ${manifest.artifacts[a] ? 'available' : 'missing'}">${a}: ${manifest.artifacts[a] ? '✓' : '✗'}</span>
                  `).join('')}
                </div>
                <div class="assertions">
                  ${manifest.assertions.map(a => `
                    <span class="assertion ${a.pass ? 'pass' : 'fail'}">${a.id}: ${a.pass ? '✓' : '✗'}</span>
                  `).join('')}
                </div>
                ${manifest.artifacts.cast ? `
                  <div class="player-container">
                    <asciinema-player src="../.reports/demo-baselines/${run.name}/${tourId}/cli.cast" cols="120" rows="40" preload></asciinema-player>
                  </div>
                ` : ''}
                ${manifest.artifacts.mp4 ? `
                  <div class="player-container">
                    <video controls src="../.reports/demo-baselines/${run.name}/${tourId}/ui.mp4"></video>
                  </div>
                ` : manifest.artifacts.webm ? `
                  <div class="player-container">
                    <video controls src="../.reports/demo-baselines/${run.name}/${tourId}/ui.webm"></video>
                  </div>
                ` : ''}
              </div>
            `).join('')}
          </div>
        </div>
      `).join('')}
    </div>
  </div>

  <script src="https://cdn.jsdelivr.net/npm/asciinema-player@3.6.0/dist/asciinema-player.min.js"></script>
</body>
</html>`;

  mkdirSync(outputDir, { recursive: true });
  writeFileSync(join(outputDir, 'index.html'), html);
  console.log(`Gallery generated at ${join(outputDir, 'index.html')}`);
}

async function main(): Promise<void> {
  const { has, str, list } = parseFlags();

  const outputDir = str('--output', join(ROOT, 'docs', 'demos'));
  const runsDir = join(ROOT, '.reports', 'demo-runs');
  const baselinesDir = join(ROOT, '.reports', 'demo-baselines');

  console.log('Generating demo gallery...');
  console.log(`Runs dir: ${runsDir}`);
  console.log(`Baselines dir: ${baselinesDir}`);
  console.log(`Output dir: ${outputDir}`);

  generateGallery(runsDir, baselinesDir, outputDir);

  console.log('\nDone! Open the generated index.html in a browser to view the gallery.');
}

main().catch(console.error);