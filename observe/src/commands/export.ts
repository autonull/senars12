import type { Flags } from '@senars/util/cli';
import { findBundle, Paths } from '../bundle.js';
import { fail, requireBundle } from './helpers.js';
import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import { getLogger } from '../logger.js';

const logger = getLogger('ObserveExport');

async function createGifFromFrames(bundleDir: string, outputPath: string): Promise<void> {
  logger.info('Creating GIF from frames', { bundleDir, outputPath });

  try {
    // @ts-ignore - optional dependency
    const { createGIF } = await import('gif-encoder-2');
    // @ts-ignore - optional dependency
    const { createCanvas, loadImage } = await import('canvas');
    const framesDir = join(bundleDir, 'frames');
    const frameFiles = (await fs.readdir(framesDir))
      .filter((f: string) => f.endsWith('.jpg') || f.endsWith('.png'))
      .sort();

    if (frameFiles.length === 0) throw new Error('No frames found');

    const gif = createGIF({ repeat: 0, delay: 100 });
    const writeStream = require('fs').createWriteStream(outputPath);
    gif.pipe(writeStream);

    for (const frameFile of frameFiles) {
      const frameBuffer = await fs.readFile(join(framesDir, frameFile));
      const img = await loadImage(frameBuffer);
      const canvas = createCanvas(img.width, img.height);
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);
      gif.addFrame(ctx.getImageData(0, 0, img.width, img.height));
    }

    gif.end();
    await new Promise<void>((resolve, reject) => {
      writeStream.on('finish', resolve);
      writeStream.on('error', reject);
    });

    logger.info('GIF created', { outputPath, frames: frameFiles.length });
  } catch (error) {
    logger.error('GIF creation failed', error instanceof Error ? error : new Error(String(error)));
    throw error;
  }
}

export async function cmdExport(flags: Flags): Promise<number> {
  const runId = flags.positional.shift();
  const format = flags.str('format', '') || flags.str('f', '');
  const output = flags.str('output', '') || flags.str('o', '');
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