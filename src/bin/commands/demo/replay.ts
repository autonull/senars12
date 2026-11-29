/**
 * `senars demo replay` — Replay recorded demo tours.
 */

import { runEntrypoint } from '../../lib/fatal-error';
import { standardSections, type HelpSection } from '../../lib/cli-utils';
import type { CommandModule } from '../../lib/cli';
import { parseFlags } from '@senars/util/cli';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { findManifest, loadManifest, type Manifest } from './lib/manifest';
import { getDemoRunsDir, getDemoBaselinesDir } from './lib/paths';
import { getDemoRoot } from './lib/paths';
import { getAllTourIds } from './tours';

const ROOT = getDemoRoot(import.meta.url);

async function replayCli(castPath: string): Promise<void> {
  if (!existsSync(castPath)) {
    console.error(`Cast file not found: ${castPath}`);
    process.exit(1);
  }

  console.log(`Replaying CLI recording: ${castPath}`);
  console.log('Press Ctrl+C to stop\n');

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
      '--tour <id>          Filter by tour (default: all discovered tours)',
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
      ? join(getDemoRunsDir(ROOT), runName)
      : join(getDemoBaselinesDir(ROOT), baselineName);

    if (!existsSync(baseDir)) {
      console.error(`Directory not found: ${baseDir}`);
      process.exit(1);
    }

    // Dynamically discover tour directories
    const allTours = getAllTourIds();
    const tours = tourFilter && tourFilter !== 'all'
      ? [tourFilter]
      : allTours;

    for (const tourId of tours) {
      const tourDir = join(baseDir, tourId);

      if (!existsSync(tourDir)) {
        console.warn(`Tour directory not found: ${tourDir}`);
        continue;
      }

      const manifest = await loadManifest(tourDir);
      if (!manifest) {
        console.warn(`Manifest not found for ${tourId}`);
        continue;
      }

      console.log(`\n=== ${tourId} ===`);
      await showTourInfo(manifest);

      if (cliOnly && manifest.artifacts.cast) {
        const castPath = await findManifest(tourDir);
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