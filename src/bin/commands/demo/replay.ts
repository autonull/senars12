/**
 * `senars demo replay` — Replay recorded demo tours.
 */

import { runEntrypoint } from '../../lib/fatal-error';
import { standardSections, type HelpSection } from '../../lib/cli-utils';
import type { CommandModule } from '../../lib/cli';
import { parseFlags } from '@senars/util/cli';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = resolve(__dirname, '../../../..');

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

async function replayCli(castPath: string): Promise<void> {
  const { spawn } = await import('node:child_process');
  const { existsSync } = await import('node:fs');

  if (!existsSync(castPath)) {
    console.error(`Cast file not found: ${castPath}`);
    process.exit(1);
  }

  console.log(`Replaying CLI recording: ${castPath}`);
  console.log('Press Ctrl+C to stop\n');

  // Use asciinema-player or cat the cast file for terminal replay
  // For now, just show the events
  const content = readFileSync(castPath, 'utf-8');
  const lines = content.trim().split('\n');

  const header = JSON.parse(lines[0]);
  console.log(`Title: ${header.title ?? 'Untitled'}`);
  console.log(`Resolution: ${header.width}x${header.height}`);
  console.log(`Recorded: ${new Date(header.timestamp * 1000).toISOString()}`);
  console.log(`Events: ${lines.length - 1}`);
  console.log('---');

  for (let i = 1; i < lines.length; i++) {
    const [time, type, data] = JSON.parse(lines[i]);
    const prefix = type === 'o' ? '▶' : type === 'i' ? '▷' : '⟳';
    process.stdout.write(`${prefix} [${time.toFixed(3)}s] `);
    process.stdout.write(data);
  }
  console.log('\n---');
  console.log('Replay complete');
}

async function showTourInfo(manifest: Manifest): void {
  console.log(`Tour: ${manifest.tourId}`);
  console.log(`Run ID: ${manifest.runId}`);
  console.log(`Recorded: ${manifest.recordedAt}`);
  console.log(`Duration: ${(manifest.durationMs / 1000).toFixed(1)}s`);
  console.log(`Resolution: ${manifest.resolution.width}x${manifest.resolution.height}`);
  console.log(`FPS: ${manifest.fps}`);
  console.log(`Draft: ${manifest.draftMode ? 'yes' : 'no'}`);
  console.log(`Git SHA: ${manifest.gitSha.substring(0, 8)}`);
  console.log('\nArtifacts:');
  for (const [name, hash] of Object.entries(manifest.artifacts)) {
    console.log(`  ${name}: ${hash ?? 'missing'}`);
  }
  console.log('\nSteps:');
  for (const step of manifest.steps) {
    console.log(`  ${step.id}: ${step.label} (${step.durationSec}s, ${step.action})`);
  }
  console.log('\nAssertions:');
  for (const assertion of manifest.assertions) {
    const status = assertion.pass ? '✓' : '✗';
    console.log(`  ${status} ${assertion.id} (${assertion.severity}): ${assertion.details}`);
  }
}

const sections: HelpSection[] = [
  standardSections.usage('senars demo replay', 'Replay recorded demo tours'),
  {
    title: 'Options',
    lines: [
      '--run <name>         Run name (directory in .reports/demo-runs/)',
      '--baseline <name>    Baseline name (directory in .reports/demo-baselines/)',
      '--tour <id>          Filter by tour: arcade | repl | observe | dashboard',
      '--cli-only           Replay only CLI recording (asciicast)',
    ],
  },
  standardSections.examples([
    'senars demo replay --run arcade-1795893899179',
    'senars demo replay --baseline v1.0 --tour arcade',
    'senars demo replay --run my-run --cli-only',
  ]),
];

export const demoReplayModule: CommandModule = {
  main: async () => {
    const { has, str, list } = parseFlags();

    const runName = str('--run');
    const baselineName = str('--baseline');
    const tourFilter = str('--tour');
    const cliOnly = has('--cli-only');

    if (!runName && !baselineName) {
      console.error('Error: --run or --baseline is required');
      process.exit(1);
    }

    const baseDir = runName
      ? join(ROOT, '.reports', 'demo-runs', runName)
      : join(ROOT, '.reports', 'demo-baselines', baselineName);

    if (!existsSync(baseDir)) {
      console.error(`Directory not found: ${baseDir}`);
      process.exit(1);
    }

    const tours = tourFilter && tourFilter !== 'all'
      ? [tourFilter]
      : ['arcade', 'repl', 'observe', 'dashboard'];

    for (const tourId of tours) {
      const tourDir = join(baseDir, tourId);

      if (!existsSync(tourDir)) {
        console.warn(`Tour directory not found: ${tourDir}`);
        continue;
      }

      const manifest = loadManifest(tourDir);
      if (!manifest) {
        console.warn(`Manifest not found for ${tourId}`);
        continue;
      }

      console.log(`\n=== ${tourId} ===`);
      await showTourInfo(manifest);

      if (cliOnly && manifest.artifacts.cast) {
        const castPath = findManifest(tourDir);
        if (castPath) {
          const castDir = join(castPath, '..');
          const castFile = join(castDir, 'cli.cast');
          console.log('\n--- CLI Replay ---');
          await replayCli(castFile);
        }
      }
    }
  },
  sections,
  subcommands: new Map(),
};

if (import.meta.url === `file://${process.argv[1]}`) {
  const { runCLI } = await import('../../lib/cli-utils');
  runCLI(demoReplayModule.main, { sections: demoReplayModule.sections, version: '0.0.0' });
}