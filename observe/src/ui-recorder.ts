import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import { periodic } from '@senars/util/async';
import { getLogger } from './logger.js';

const logger = getLogger('UIRecorder');

export interface UIRecorderOptions {
  bundleDir: string;
  videoStartTime: number;
  keyframeMarks: string[];
  maxFrames: number;
  uiUrl?: string;
}

export interface UIRecorderState {
  videoPath: string;
  tracePath: string;
  framesDir: string;
  frameHashes: Array<{ hash: string; timestamp: number; markId: string }>;
  frameCounter: number;
  lastFrameHash: string;
  identicalFrameCount: number;
  frameCaptureStop: (() => void) | null;
}

/** Structural seam over the Playwright page fields keyframe capture drives. */
export interface KeyframePage {
  screenshot(options: { fullPage: boolean; type: string; quality: number }): Promise<Buffer>;
}

export class UIRecorder {
  #options: UIRecorderOptions;
  #context: any = null;
  #page: any = null;
  #state: UIRecorderState;

  constructor(options: UIRecorderOptions) {
    this.#options = options;
    this.#state = {
      videoPath: join(options.bundleDir, 'ui.webm'),
      tracePath: join(options.bundleDir, 'ui-trace.zip'),
      framesDir: join(options.bundleDir, 'frames'),
      frameHashes: [],
      frameCounter: 0,
      lastFrameHash: '',
      identicalFrameCount: 0,
      frameCaptureStop: null,
    };
  }

  async start(): Promise<void> {
    await fs.mkdir(this.#state.framesDir, { recursive: true });

    try {
      const { chromium } = await import('playwright-core');
      const browser = await chromium.launch({ headless: true });
      this.#context = await browser.newContext({
        recordVideo: { dir: this.#options.bundleDir, size: { width: 1280, height: 720 } },
        viewport: { width: 1280, height: 720 },
      });
      await this.#context.tracing.start({ screenshots: true, snapshots: true });
      this.#page = await this.#context.newPage();
      this.#page.on('websocket', () => logger.debug('WebSocket opened'));
      this.#page.on('framenavigated', () => this.#captureKeyframe('navigation'));
      this.#state.frameCaptureStop = periodic(() => this.#captureKeyframe('periodic'), 5000);

      if (this.#options.uiUrl) {
        try {
          await this.#page.goto(this.#options.uiUrl, { waitUntil: 'networkidle', timeout: 30000 });
          logger.info('Navigated to UI URL', { url: this.#options.uiUrl });
        } catch (e) {
          logger.warn('Failed to navigate to UI URL', { url: this.#options.uiUrl, error: e });
        }
      }
    } catch (e) {
      logger.warn('Failed to start UI recording', { error: e });
    }
  }

  async captureKeyframe(markId: string): Promise<void> {
    await this.#captureKeyframe(markId);
  }

  async #captureKeyframe(markId: string): Promise<void> {
    await captureKeyframeInto(this.#page, this.#options, this.#state, markId);
  }


  async stop(): Promise<UIRecorderState> {
    const state = this.#state;
    state.frameCaptureStop?.();
    state.frameCaptureStop = null;

    if (this.#context) {
      await this.#context.tracing.stop({ path: state.tracePath }).catch(() => {});
      await this.#context.close().catch(() => {});
      this.#context = null;
      this.#page = null;
    }

    return state;
  }

  get state(): UIRecorderState {
    return this.#state;
  }
}

/**
 * Keyframe capture over an injected page (fake-page harness seam, TODO21
 * area C): guards and the internal catch are the settle contract —
 * screenshot/fs failures log a warn and resolve; a missing page or an
 * unlisted mark is a no-op. The class delegates here (tick and direct
 * `captureKeyframe` alike).
 */
export const captureKeyframeInto = async (
  page: KeyframePage | null,
  options: UIRecorderOptions,
  state: UIRecorderState,
  markId: string
): Promise<void> => {
  const { maxFrames, keyframeMarks } = options;

  if (state.frameCounter >= maxFrames || !page) return;

  if (!keyframeMarks.includes(markId) && markId !== 'navigation' && markId !== 'periodic') return;

  try {
    const { hashShort } = await import('./bundle.js');
    const hash = hashShort(
      await page.screenshot({ fullPage: true, type: 'jpeg', quality: 80 })
    );

    if (hash === state.lastFrameHash) {
      state.identicalFrameCount++;
      if (state.identicalFrameCount >= 6)
        logger.debug('Frozen UI', { markId, identicalFrames: state.identicalFrameCount });
      return;
    }
    state.identicalFrameCount = 0;
    state.lastFrameHash = hash;

    await fs.writeFile(
      join(
        state.framesDir,
        `frame_${state.frameCounter.toString().padStart(4, '0')}_${markId}.jpg`
      ),
      Buffer.from(hash, 'hex')
    );
    state.frameHashes.push({ hash, timestamp: Date.now(), markId });
    state.frameCounter++;
  } catch (e) {
    logger.warn('Keyframe capture failed', { markId, error: e });
  }
};
