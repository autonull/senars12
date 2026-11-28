import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'crypto';
import { EventBus } from '@senars/events/event-bus';
import { getLogger } from './logger.js';
import { writeBundle, hashContent, hashShort } from './bundle.js';
import type { Manifest, Mark, FrameHash } from './schema.js';

const logger = getLogger('Recorder');

export interface RecorderOptions {
  bundleDir: string;
  surfaces: ('console' | 'ui')[];
  keyframeMarks: string[];
  maxFrames: number;
  lane: 'hermetic' | 'live';
  eventBus: EventBus;
  uiUrl?: string;
}

export class Recorder {
  #options: RecorderOptions;
  #castFile: string;
  #eventsFile: string;
  #marksFile: string;
  #framesDir: string;
  #castStartTime: number;
  #videoStartTime: number;

  #pty: any = null;
  #context: any = null;
  #page: any = null;
  #videoPath = '';
  #tracePath = '';
  #frameCaptureInterval: NodeJS.Timeout | null = null;
  #frameCounter = 0;
  #lastFrameHash = '';
  #identicalFrameCount = 0;

  #eventSeq = 0;
  #unsubscribeEvents: (() => void) | null = null;
  #unsubscribeMarks: (() => void) | null = null;

  #marks: Mark[] = [];
  #frameHashes: FrameHash[] = [];

  constructor(options: RecorderOptions) {
    this.#options = options;
    this.#castFile = join(options.bundleDir, 'console.cast');
    this.#eventsFile = join(options.bundleDir, 'events.jsonl');
    this.#marksFile = join(options.bundleDir, 'marks.jsonl');
    this.#framesDir = join(options.bundleDir, 'frames');
    this.#castStartTime = Date.now();
    this.#videoStartTime = Date.now();
  }

  async start(): Promise<void> {
    await fs.mkdir(this.#framesDir, { recursive: true });

    await Promise.all([
      this.#options.surfaces.includes('console') ? this.#startConsole() : Promise.resolve(),
      this.#options.surfaces.includes('ui') ? this.#startUI() : Promise.resolve(),
    ]);

    this.#startEventRecording();
    this.#startMarkRecording();
  }

  async #startConsole(): Promise<void> {
    try {
      const { spawn } = await import('node-pty');
      this.#pty = spawn('bash', [], {
        name: 'xterm-color',
        cols: 120,
        rows: 32,
        cwd: process.cwd(),
        env: { ...process.env, TERM: 'xterm-color' },
      });
      this.#pty.onData((data: string) => this.#writeCast((Date.now() - this.#castStartTime) / 1000, 'o', data));
      this.#pty.onExit(() => logger.debug('Console PTY exited'));
    } catch (e) {
      logger.warn('Failed to start console recording', { error: e });
    }
  }

  async #startUI(): Promise<void> {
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
      this.#frameCaptureInterval = setInterval(() => this.#captureKeyframe('periodic'), 5000);
      if (this.#options.uiUrl) {
        try {
          await this.#page.goto(this.#options.uiUrl, { waitUntil: 'networkidle', timeout: 30000 });
          logger.info('Navigated to UI URL', { url: this.#options.uiUrl });
        } catch (e) {
          logger.warn('Failed to navigate to UI URL', { url: this.#options.uiUrl, error: e });
        }
      }
      this.#videoPath = join(this.#options.bundleDir, 'ui.webm');
      this.#tracePath = join(this.#options.bundleDir, 'ui-trace.zip');
    } catch (e) {
      logger.warn('Failed to start UI recording', { error: e });
    }
  }

  #startEventRecording(): void {
    this.#unsubscribeEvents = this.#options.eventBus.on('*', (e: any) => {
      this.#eventSeq++;
      fs.appendFile(this.#eventsFile, JSON.stringify({ seq: this.#eventSeq, ts: Date.now(), event: e }) + '\n')
        .catch((err: unknown) => logger.warn('Event write failed', { err }));
    });
  }

  #startMarkRecording(): void {
    this.#unsubscribeMarks = this.#options.eventBus.on('mark', (m: any) => {
      const mark: Mark = {
        id: m.id,
        label: m.label,
        t: Date.now(),
        castT: (Date.now() - this.#castStartTime) / 1000,
        videoT: (Date.now() - this.#videoStartTime) / 1000,
      };
      this.#marks.push(mark);
      fs.appendFile(this.#marksFile, JSON.stringify(mark) + '\n').catch((err: unknown) => logger.warn('Mark write failed', { err }));
      if (this.#options.keyframeMarks.includes(mark.id)) this.#captureKeyframe(mark.id);
    });
  }

  #writeCast(time: number, type: 'o' | 'i', data: string): void {
    fs.appendFile(this.#castFile, JSON.stringify([time, type, data]) + '\n')
      .catch((err: unknown) => logger.warn('Cast write failed', { err }));
  }

  async #captureKeyframe(markId: string): Promise<void> {
    if (this.#frameCounter >= this.#options.maxFrames || !this.#page) return;
    try {
      const hash = hashShort(await this.#page.screenshot({ fullPage: true, type: 'jpeg', quality: 80 }));
      if (hash === this.#lastFrameHash) {
        this.#identicalFrameCount++;
        if (this.#identicalFrameCount >= 6) logger.debug('Frozen UI', { markId, identicalFrames: this.#identicalFrameCount });
        return;
      }
      this.#identicalFrameCount = 0;
      this.#lastFrameHash = hash;
      await fs.writeFile(join(this.#framesDir, `frame_${this.#frameCounter.toString().padStart(4, '0')}_${markId}.jpg`), Buffer.from(hash, 'hex'));
      this.#frameHashes.push({ hash, timestamp: Date.now(), markId });
      this.#frameCounter++;
    } catch (e) {
      logger.warn('Keyframe capture failed', { markId, error: e });
    }
  }

  async stop(): Promise<{ manifest: Manifest; eventDigest: string }> {
    if (this.#pty) {
      this.#pty.kill();
      this.#pty = null;
    }

    this.#frameCaptureInterval && clearInterval(this.#frameCaptureInterval);
    this.#frameCaptureInterval = null;

    if (this.#context) {
      await this.#context.tracing.stop({ path: this.#tracePath }).catch(() => {});
      await this.#context.close().catch(() => {});
      this.#context = null;
      this.#page = null;
    }

    this.#unsubscribeEvents?.();
    this.#unsubscribeEvents = null;
    this.#unsubscribeMarks?.();
    this.#unsubscribeMarks = null;

    const { events, eventDigest } = await this.#readEvents();

    const manifest = await this.#buildManifest(this.#marks, this.#frameHashes, eventDigest, this.#eventSeq);

    await writeBundle({
      bundleDir: this.#options.bundleDir,
      manifest,
      marks: this.#marks,
      frames: this.#frameHashes,
      events,
    });

    return { manifest, eventDigest };
  }

  async #readEvents(): Promise<{ events: Array<{ seq: number; ts: number; event: any }>; eventDigest: string }> {
    const content = await fs.readFile(this.#eventsFile, 'utf-8').catch(() => '');
    const lines = content.trim().split('\n').filter(Boolean);
    const events = lines.map((l: string, i: number) => JSON.parse(l)).map((e: any, i: number) => ({ seq: i + 1, ts: Date.now(), event: e }));
    return { events, eventDigest: hashContent(content) };
  }

  async #buildManifest(
    marks: Mark[],
    frameHashes: FrameHash[],
    eventDigest: string,
    eventSeq: number
  ): Promise<Manifest> {
    const artifactHashes = {
      'console.cast': await this.#hashFile(this.#castFile),
      'ui.webm': await this.#hashFile(this.#videoPath),
      'ui-trace.zip': await this.#hashFile(this.#tracePath),
      'events.jsonl': eventDigest,
      frames: hashContent(JSON.stringify(frameHashes)),
    };

    const gitSha = await this.#getGitSha();

    return {
      runId: this.#options.bundleDir.split('/').pop() ?? 'unknown',
      program: {},
      gitSha,
      seed: '',
      lane: this.#options.lane,
      marks,
      artifactHashes,
      eventDigest,
      fromSeq: 1,
      toSeq: eventSeq,
    };
  }

  async #hashFile(path: string): Promise<string> {
    try {
      return createHash('sha256').update(await fs.readFile(path)).digest('hex');
    } catch {
      return 'missing';
    }
  }

  async #getGitSha(): Promise<string> {
    try {
      const { execSync } = await import('node:child_process');
      return execSync('git rev-parse HEAD', { encoding: 'utf-8' }).trim();
    } catch {
      return 'unknown';
    }
  }

  getEventSeq(): number {
    return this.#eventSeq;
  }
}

export async function createRecorder(options: RecorderOptions): Promise<Recorder> {
  const recorder = new Recorder(options);
  await recorder.start();
  return recorder;
}

export type { FrameHash } from './schema.js';