import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import { getLogger } from './logger.js';

const logger = getLogger('ObserveExport');

export async function createGifFromFrames(bundleDir: string, outputPath: string): Promise<void> {
  logger.info('Creating GIF from frames', { bundleDir, outputPath });

  try {
    // @ts-expect-error - optional dependency
    const { createGIF } = await import('gif-encoder-2');
    // @ts-expect-error - optional dependency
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
