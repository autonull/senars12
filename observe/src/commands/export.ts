import type { Flags } from '@senars/util/cli';
import { findBundle, Paths } from '../bundle.js';
import { createGifFromFrames } from '../export.js';
import { fail, requireBundle } from './helpers.js';
import { promises as fs } from 'node:fs';
import { join } from 'node:path';

export async function cmdExport(flags: Flags): Promise<number> {
  const runId = flags.positional.shift();
  const format = flags.str('--format', '') || flags.str('-f', '');
  const output = flags.str('--output', '') || flags.str('-o', '');
  if (!runId || !format) return fail('Error: runId and --format required');

  try {
    const bundleDir = requireBundle(runId, flags);
    const outputPath = output || join(Paths.generatedObservations, `${runId}.${format}`);

    switch (format) {
      case 'gif': await createGifFromFrames(bundleDir, outputPath); break;
      case 'webm': await fs.cp(join(bundleDir, 'ui.webm'), outputPath); break;
      case 'cast': await fs.cp(join(bundleDir, 'console.cast'), outputPath); break;
      case 'report': await fs.cp(join(bundleDir, 'report.md'), outputPath); break;
      default: return fail(`Error: Unknown format: ${format}`);
    }

    console.log(`Exported to: ${outputPath}`);
    return 0;
  } catch (error) {
    return fail(`Error: ${error instanceof Error ? error.message : String(error)}`);
  }
}

export const exportCommand = {
  name: 'export',
  description: 'Export bundle to GIF/webm/cast/report',
  usage: 'senars observe export <runId> --format <gif|webm|cast|report> [--output <path>]',
  execute: cmdExport,
};