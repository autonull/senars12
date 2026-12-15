/**
 * `senars demo edit` — Trim a recorded UI take to its marks at the final frame rate.
 */

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseFlags } from '@senars/util/cli';
import type { CommandModule } from '../../lib/cli';
import { type HelpSection, standardSections } from '../../lib/cli-utils';
import { getDemoRoot, getDemoRunsDir, getManifestPath } from './lib/paths';
import type { Manifest } from './lib/types';

const ROOT = getDemoRoot(import.meta.url);

const LEAD_IN_SEC = 0.25;
const TAIL_OUT_SEC = 0.5;

export interface TrimBounds {
  startSec: number;
  endSec: number;
}

/** The mark span of a UI take, padded for a clean in/out. Null if the take has no video marks. */
export function computeTrimBounds(manifest: Manifest): TrimBounds | null {
  const marks = manifest.marks.filter(
    (m): m is typeof m & { videoT: number } => typeof m.videoT === 'number'
  );
  if (marks.length < 2) return null;

  const first = marks[0];
  const last = marks.at(-1);
  if (!first || !last) return null;
  const startSec = Math.max(0, first.videoT - LEAD_IN_SEC);
  const endSec = last.videoT + TAIL_OUT_SEC;
  return endSec > startSec ? { startSec, endSec } : null;
}

export function buildTrimArgs(
  source: string,
  output: string,
  bounds: TrimBounds,
  fps: number
): string[] {
  return [
    '-y',
    '-i',
    source,
    '-ss',
    bounds.startSec.toFixed(3),
    '-to',
    bounds.endSec.toFixed(3),
    '-vf',
    `fps=${fps}`,
    '-c:v',
    'libx264',
    '-crf',
    '23',
    '-preset',
    'medium',
    '-movflags',
    '+faststart',
    '-an',
    output,
  ];
}

function latestRunDir(runsDir: string): string | null {
  if (!existsSync(runsDir)) return null;
  const entries = readdirSync(runsDir, { withFileTypes: true }).filter((e) => e.isDirectory());
  entries.sort(
    (a, b) => statSync(join(runsDir, b.name)).mtimeMs - statSync(join(runsDir, a.name)).mtimeMs
  );
  return entries[0] ? join(runsDir, entries[0].name) : null;
}

export const demoEditModule: CommandModule = {
  main: async () => {
    const { str, num } = parseFlags();
    const runArg = str('--run');
    const tourFilter = str('--tour');
    const fps = num('--fps', 60);
    const outputDir = str('--output');

    const runsDir = getDemoRunsDir(ROOT);
    const runDir = runArg
      ? existsSync(runArg)
        ? resolve(runArg)
        : join(runsDir, runArg)
      : latestRunDir(runsDir);

    if (!runDir || !existsSync(runDir)) {
      console.error(`Run directory not found: ${runArg ?? '(latest)'}`);
      process.exit(1);
    }

    const targetDir = outputDir ? resolve(outputDir) : join(runDir, 'edit');
    mkdirSync(targetDir, { recursive: true });

    const tourDirs = readdirSync(runDir, { withFileTypes: true })
      .filter((e) => e.isDirectory())
      .map((e) => e.name)
      .filter((tourId) => tourFilter === 'all' || !tourFilter || tourId === tourFilter)
      .sort();

    const cuts: Array<{
      tourId: string;
      source: string;
      output: string;
      bounds: TrimBounds;
    }> = [];

    for (const tourId of tourDirs) {
      const tourDir = join(runDir, tourId);
      const manifestPath = getManifestPath(tourDir);
      if (!existsSync(manifestPath)) continue;

      const manifest = JSON.parse(readFileSync(manifestPath, 'utf-8')) as Manifest;
      if (!manifest.artifacts.webm) continue;

      const source = join(tourDir, 'ui.webm');
      if (!existsSync(source)) {
        console.warn(`Skipping ${tourId}: ui.webm is missing`);
        continue;
      }

      const bounds = computeTrimBounds(manifest);
      if (!bounds) {
        console.warn(`Skipping ${tourId}: no video marks`);
        continue;
      }

      const output = join(targetDir, `${tourId}.mp4`);
      const result = spawnSync('ffmpeg', buildTrimArgs(source, output, bounds, fps), {
        stdio: 'ignore',
      });

      if (result.status !== 0) {
        console.error(`Edit failed for ${tourId}`);
        process.exitCode = 1;
        continue;
      }

      cuts.push({ tourId, source, output, bounds });
      console.log(
        `  ${tourId}: ${bounds.startSec.toFixed(2)}s → ${bounds.endSec.toFixed(2)}s @ ${fps}fps`
      );
    }

    if (cuts.length === 0) {
      console.error('No UI take with video marks to edit');
      process.exitCode = 1;
      return;
    }

    const editPath = join(targetDir, 'edit.json');
    writeFileSync(
      editPath,
      JSON.stringify({ runDir, fps, generatedAt: new Date().toISOString(), cuts }, null, 2)
    );

    console.log(`\nEdited ${cuts.length} take(s) into ${targetDir}`);
    console.log(`Edit log: ${editPath}`);
  },
  sections: [
    standardSections.usage(
      'senars demo edit',
      'Trim a recorded take to its marks at the final frame rate'
    ),
    {
      title: 'Options',
      lines: [
        '--run <name|path>    Run directory (default: latest under .reports/demo-runs/)',
        '--tour <id>          Tour to edit: imagine | induction | contradiction | drift | observe | all (default: all)',
        '--fps <n>            Frame rate for the cut (default: 60)',
        '--output <dir>       Output directory (default: <runDir>/edit)',
      ],
    },
  ] satisfies HelpSection[],
  subcommands: new Map(),
};
