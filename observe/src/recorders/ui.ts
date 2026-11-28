import { join } from 'node:path';
import { getLogger } from '../logger.js';

const logger = getLogger('UIRecorder');

export interface UIRecorder {
  start(bundleDir: string, uiUrl?: string): Promise<void>;
  stop(): Promise<void>;
  captureKeyframe(markId: string): Promise<void>;
  getVideoPath(): string;
  getTracePath(): string;
  getPage(): any;
}

export function createUIRecorder(
  bundleDir: string,
  maxFrames: number,
  keyframeMarks: string[],
  onCaptureKeyframe: (markId: string) => Promise<void>
): UIRecorder {
  let context: any = null;
  let page: any = null;
  let videoPath = '';
  let tracePath = '';
  let frameCaptureInterval: NodeJS.Timeout | null = null;
  let frameCounter = 0;
  let lastFrameHash = '';
  let identicalFrameCount = 0;

  return {
    async start(bundleDir: string, uiUrl?: string): Promise<void> {
      try {
        const { chromium } = await import('playwright-core');
        const browser = await chromium.launch({ headless: true });
        context = await browser.newContext({
          recordVideo: { dir: bundleDir, size: { width: 1280, height: 720 } },
          viewport: { width: 1280, height: 720 },
        });
        await context.tracing.start({ screenshots: true, snapshots: true });
        page = await context.newPage();
        page.on('websocket', () => logger.debug('WebSocket opened'));
        page.on('framenavigated', () => this.captureKeyframe('navigation'));
        frameCaptureInterval = setInterval(() => this.captureKeyframe('periodic'), 5000);
        if (uiUrl) {
          try {
            await page.goto(uiUrl, { waitUntil: 'networkidle', timeout: 30000 });
            logger.info('Navigated to UI URL', { url: uiUrl });
          } catch (e) {
            logger.warn('Failed to navigate to UI URL', { url: uiUrl, error: e });
          }
        }
        videoPath = join(bundleDir, 'ui.webm');
        tracePath = join(bundleDir, 'ui-trace.zip');
      } catch (e) {
        logger.warn('Failed to start UI recording', { error: e });
      }
    },

    async stop(): Promise<void> {
      frameCaptureInterval && clearInterval(frameCaptureInterval);
      frameCaptureInterval = null;
      if (context) {
        await context.tracing.stop({ path: tracePath }).catch(() => {});
        await context.close().catch(() => {});
        context = null;
        page = null;
      }
    },

    async captureKeyframe(markId: string): Promise<void> {
      if (frameCounter >= maxFrames || !page) return;
      try {
        const { hashShort } = await import('../bundle.js');
        const hash = hashShort(await page.screenshot({ fullPage: true, type: 'jpeg', quality: 80 }));
        if (hash === lastFrameHash) {
          identicalFrameCount++;
          if (identicalFrameCount >= 6) logger.debug('Frozen UI', { markId, identicalFrames: identicalFrameCount });
          return;
        }
        identicalFrameCount = 0;
        lastFrameHash = hash;
        await onCaptureKeyframe(markId);
        frameCounter++;
      } catch (e) {
        logger.warn('Keyframe capture failed', { markId, error: e });
      }
    },

    getVideoPath(): string { return videoPath; },
    getTracePath(): string { return tracePath; },
    getPage(): any { return page; },
  };
}