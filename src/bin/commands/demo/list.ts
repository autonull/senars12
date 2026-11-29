/**
 * `senars demo list` — List available tours and recorded runs.
 */

import { runEntrypoint } from '../../lib/fatal-error';
import { standardSections, type HelpSection } from '../../lib/cli-utils';
import type { CommandModule } from '../../lib/cli';
import { parseFlags } from '@senars/util/cli';
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { loadManifest } from './lib/manifest';
import { getDemoRunsDir, getDemoBaselinesDir } from './lib/paths';
import { getDemoRoot } from './lib/paths';
import { TOUR_REGISTRY, getAllTourIds } from './tours';
import type { Manifest } from './lib/types';

const ROOT = getDemoRoot(import.meta.url);

async function listRuns(baseDir: string, label: string): Promise<void> {
  console.log(`\n${label}:`);
  console.log('─'.repeat(80));

  if (!existsSync(baseDir)) {
    console.log('  (directory does not exist)');
    return;
  }

  const entries = readdirSync(baseDir, { withFileTypes: true })
    .filter(e => e.isDirectory())
    .sort((a, b) => {
      const aStat = statSync(join(baseDir, a.name));
      const bStat = statSync(join(baseDir, b.name));
      return bStat.mtimeMs - aStat.mtimeMs;
    });

  if (entries.length === 0) {
    console.log('  (no runs)');
    return;
  }

  for (const entry of entries) {
    const runDir = join(baseDir, entry.name);
    const stat = statSync(runDir);

    const tourDirs = readdirSync(runDir, { withFileTypes: true })
      .filter(e => e.isDirectory())
      .map(e => e.name);

    const tourInfos: string[] = [];

    for (const tourId of tourDirs) {
      const tourDir = join(runDir, tourId);
      const manifest = await loadManifest(tourDir);
      if (manifest) {
        const status = manifest.assertions.every(a => a.pass) ? '✓' : '✗';
        const artifactCount = Object.values(manifest.artifacts).filter(v => v).length;
        tourInfos.push(`${tourId}:${status}(${artifactCount}/4)`);
      } else {
        tourInfos.push(`${tourId}:?`);
      }
    }

    const dateStr = stat.mtime.toISOString().split('T')[0];
    const timeStr = stat.mtime.toTimeString().split(' ')[0];

    console.log(`  ${entry.name}`);
    console.log(`    Date: ${dateStr} ${timeStr}`);
    console.log(`    Tours: ${tourInfos.join('  ')}`);
  }
}

function listTours(): void {
  console.log('\nAvailable Tours:');
  console.log('─'.repeat(80));

  for (const tourId of getAllTourIds()) {
    const tour = TOUR_REGISTRY[tourId];
    console.log(`  ${tour.id}`);
    console.log(`    Name: ${tour.name}`);
    console.log(`    Description: ${tour.description}`);
    console.log(`    CLI: ${tour.cliCommand ? 'yes' : 'no (UI only)'}`);
  }
}

const sections: HelpSection[] = [
  standardSections.usage('senars demo list', 'List available tours and recorded runs'),
  {
    title: 'Options',
    lines: [
      '--runs               List recorded runs (default: true)',
      '--baselines          List baseline recordings',
      '--tours              List available tour definitions (default: true)',
      '--all                List everything',
    ],
  },
  standardSections.examples([
    'senars demo list',
    'senars demo list --runs --baselines',
    'senars demo list --tours',
  ]),
];

export const demoListModule: CommandModule = {
  main: async () => {
    const { has, str, list } = parseFlags();

    const showRuns = has('--runs') || !has('--baselines') && !has('--tours') && !has('--all');
    const showBaselines = has('--baselines') || has('--all');
    const showTours = has('--tours') || has('--all');

    if (showTours) {
      listTours();
    }

    if (showRuns) {
      await listRuns(getDemoRunsDir(ROOT), 'Recorded Runs (.reports/demo-runs)');
    }

    if (showBaselines) {
      await listRuns(getDemoBaselinesDir(ROOT), 'Baselines (.reports/demo-baselines)');
    }
  },
  sections,
  subcommands: new Map(),
};

if (import.meta.url === `file://${process.argv[1]}`) {
  const { runCLI } = await import('../../lib/cli-utils');
  runCLI(demoListModule.main, { sections: demoListModule.sections, version: '0.0.0' });
}