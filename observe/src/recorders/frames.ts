import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import { getLogger } from '../logger.js';
import { hashShort } from '../bundle.js';

const logger = getLogger('FrameRecorder');

export interface FrameHash {
  hash: string;
  timestamp: number;
  markId: string;
}

export interface FrameRecorder {
  capture(markId: string, page: any): Promise<void>;
  getFrames(): FrameHash[];
}

export function createFrameRecorder(framesDir: string, maxFrames: number): FrameRecorder {
  const frameHashes: FrameHash[] = [];
  let frameCounter = 0;
  let lastFrameHash = '';
  let identicalFrameCount = 0;

  return {
    async capture(markId: string, page: any): Promise<void> {
      if (frameCounter >= maxFrames || !page) return;
      try {
        const hash = hashShort(await page.screenshot({ fullPage: true, type: 'jpeg', quality: 80 }));
        if (hash === lastFrameHash) {
          identicalFrameCount++;
          if (identicalFrameCount >= 6) logger.debug('Frozen UI', { markId, identicalFrames: identicalFrameCount });
          return;
        }
        identicalFrameCount = 0;
        lastFrameHash = hash;
        await fs.writeFile(join(framesDir, `frame_${frameCounter.toString().padStart(4, '0')}_${markId}.jpg`), Buffer.from(hash, 'hex'));
        frameHashes.push({ hash, timestamp: Date.now(), markId });
        frameCounter++;
      } catch (e) {
        logger.warn('Keyframe capture failed', { markId, error: e });
      }
    },

    getFrames(): FrameHash[] { return [...frameHashes]; },
  };
}