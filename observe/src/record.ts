import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import { EventBus } from '@senars/events/event-bus';
import type { CognitiveEvent } from '@senars/schemas/cognitive-events';
import { getLogger } from './logger.js';
import { hashContent, hashShort, writeBundle } from './bundle.js';
import type { Manifest, Mark } from './schema.js';

const logger = getLogger('ObserveRecorder');

export interface RecorderOptions {
  bundleDir: string;
  surfaces: ('console' | 'ui')[];
  keyframeMarks: string[];
  maxFrames: number;
  lane: 'hermetic' | 'live';
  eventBus: EventBus;
  uiUrl?: string;
}

interface FrameHash { hash: string; timestamp: number; markId: string; }

export class Recorder {
  #options: RecorderOptions;
  #castFile: string;
  #eventsFile: string;
  #marksFile: string;
  #framesDir: string;
  #frameHashes: FrameHash[] = [];
  #marks: Mark[] = [];
  #castStartTime: number;
  #videoStartTime: number;
  #frameCounter = 0;
  #eventSeq = 0;
  #lastFrameHash = '';
  #identicalFrameCount = 0;
  #consolePty: any = null;
  #playwrightContext: any = null;
  #page: any = null;
  #videoPath = '';
  #tracePath = '';
  #eventUnsubscribe: (() => void) | null = null;
  #markUnsubscribe: (() => void) | null = null;
  #frameCaptureInterval: NodeJS.Timeout | null = null;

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
    this.#subscribeEvents();
    this.#subscribeMarks();
  }

  async #startConsole(): Promise<void> {
    try {
      const { spawn } = await import('node-pty');
      this.#consolePty = spawn('bash', [], { name: 'xterm-color', cols: 120, rows: 32, cwd: process.cwd(), env: { ...process.env, TERM: 'xterm-color' } });
      this.#consolePty.onData((data: string) => this.#writeCast((Date.now() - this.#castStartTime) / 1000, 'o', data));
      this.#consolePty.onExit(() => logger.debug('Console PTY exited'));
    } catch (e) { logger.warn('Failed to start console recording', { error: e }); }
  }

  async #startUI(): Promise<void> {
    try {
      const { chromium } = await import('playwright-core');
      const browser = await chromium.launch({ headless: true });
      const context = await browser.newContext({ recordVideo: { dir: this.#options.bundleDir, size: { width: 1280, height: 720 } }, viewport: { width: 1280, height: 720 } });
      await context.tracing.start({ screenshots: true, snapshots: true });
      this.#playwrightContext = context;
      this.#page = await context.newPage();
      this.#page.on('websocket', () => logger.debug('WebSocket opened'));
      this.#page.on('framenavigated', () => this.#captureKeyframe('navigation'));
      this.#frameCaptureInterval = setInterval(() => this.#captureKeyframe('periodic'), 5000);
      if (this.#options.uiUrl) {
        try { await this.#page.goto(this.#options.uiUrl, { waitUntil: 'networkidle', timeout: 30000 }); logger.info('Navigated to UI URL', { url: this.#options.uiUrl }); }
        catch (e) { logger.warn('Failed to navigate to UI URL', { url: this.#options.uiUrl, error: e }); }
      }
      this.#videoPath = join(this.#options.bundleDir, 'ui.webm');
      this.#tracePath = join(this.#options.bundleDir, 'ui-trace.zip');
    } catch (e) { logger.warn('Failed to start UI recording', { error: e }); }
  }

  #subscribeEvents(): void { this.#eventUnsubscribe = this.#options.eventBus.on('*', (e) => this.#writeEvent(e as CognitiveEvent)); }
  #subscribeMarks(): void { this.#markUnsubscribe = this.#options.eventBus.on('mark', (m) => this.#recordMark((m as any).id, (m as any).label)); }

  #writeCast(time: number, type: 'o' | 'i', data: string): void { fs.appendFile(this.#castFile, JSON.stringify([time, type, data]) + '\n').catch((err) => logger.warn('Cast write failed', { err })); }
  #writeEvent(event: CognitiveEvent): void { this.#eventSeq++; fs.appendFile(this.#eventsFile, JSON.stringify({ seq: this.#eventSeq, ts: Date.now(), event }) + '\n').catch((err) => logger.warn('Event write failed', { err })); }

  #recordMark(id: string, label: string): void {
    const mark: Mark = { id, label, t: Date.now(), castT: (Date.now() - this.#castStartTime) / 1000, videoT: (Date.now() - this.#videoStartTime) / 1000 };
    this.#marks.push(mark);
    fs.appendFile(this.#marksFile, JSON.stringify(mark) + '\n').catch((err) => logger.warn('Mark write failed', { err }));
    if (this.#options.keyframeMarks.includes(id)) this.#captureKeyframe(id);
  }

  async #captureKeyframe(markId: string): Promise<void> {
    if (this.#frameCounter >= this.#options.maxFrames || !this.#page) return;
    try {
      const hash = hashShort(await this.#page.screenshot({ fullPage: true, type: 'jpeg', quality: 80 }));
      if (hash === this.#lastFrameHash) { this.#identicalFrameCount++; if (this.#identicalFrameCount >= 6) logger.debug('Frozen UI', { markId, identicalFrames: this.#identicalFrameCount }); return; }
      this.#identicalFrameCount = 0; this.#lastFrameHash = hash;
      await fs.writeFile(join(this.#framesDir, `frame_${this.#frameCounter.toString().padStart(4, '0')}_${markId}.jpg`), Buffer.from(hash, 'hex'));
      this.#frameHashes.push({ hash, timestamp: Date.now(), markId }); this.#frameCounter++;
    } catch (e) { logger.warn('Keyframe capture failed', { markId, error: e }); }
  }

  async stop(): Promise<{ manifest: Manifest; eventDigest: string }> {
    this.#cleanup();
    const marks = await this.#readMarks();
    const { events, eventDigest } = await this.#readEvents();
    const manifest = await this.#buildManifest(marks, eventDigest);
    await writeBundle({ bundleDir: this.#options.bundleDir, manifest, marks, frames: this.#frameHashes, events });
    return { manifest, eventDigest };
  }

  async #cleanup(): Promise<void> {
    this.#consolePty?.kill(); this.#consolePty = null;
    this.#frameCaptureInterval && clearInterval(this.#frameCaptureInterval); this.#frameCaptureInterval = null;
    this.#eventUnsubscribe?.(); this.#eventUnsubscribe = null;
    this.#markUnsubscribe?.(); this.#markUnsubscribe = null;
    if (this.#playwrightContext) { await this.#playwrightContext.tracing.stop({ path: this.#tracePath }).catch(() => {}); await this.#playwrightContext.close().catch(() => {}); this.#playwrightContext = null; this.#page = null; }
  }

  async #readMarks(): Promise<Mark[]> { const c = await fs.readFile(this.#marksFile, 'utf-8').catch(() => ''); return c.trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)); }
  async #readEvents(): Promise<{ events: Array<{ seq: number; ts: number; event: any }>; eventDigest: string }> {
    const c = await fs.readFile(this.#eventsFile, 'utf-8').catch(() => '');
    const lines = c.trim().split('\n').filter(Boolean);
    return { events: lines.map((l, i) => JSON.parse(l)).map((e, i) => ({ seq: i + 1, ts: Date.now(), event: e })), eventDigest: hashContent(c) };
  }

  async #buildManifest(marks: Mark[], eventDigest: string): Promise<Manifest> {
    return { runId: this.#options.bundleDir.split('/').pop() ?? 'unknown', program: {}, gitSha: await this.#gitSha(), seed: '', lane: this.#options.lane, marks, artifactHashes: { 'console.cast': await this.#hash(this.#castFile), 'ui.webm': await this.#hash(this.#videoPath), 'ui-trace.zip': await this.#hash(this.#tracePath), 'events.jsonl': eventDigest, frames: hashContent(JSON.stringify(this.#frameHashes)) }, eventDigest, fromSeq: 1, toSeq: this.#eventSeq };
  }

  async #gitSha(): Promise<string> { try { const { execSync } = await import('node:child_process'); return execSync('git rev-parse HEAD', { encoding: 'utf-8' }).trim(); } catch { return 'unknown'; } }
  async #hash(path: string): Promise<string> { try { return hashContent(await fs.readFile(path)); } catch { return 'missing'; } }

  getMarks(): Mark[] { return [...this.#marks]; }
  getFrameHashes(): FrameHash[] { return [...this.#frameHashes]; }
  getEventSeq(): number { return this.#eventSeq; }
}

export async function createRecorder(options: RecorderOptions): Promise<Recorder> { const r = new Recorder(options); await r.start(); return r; }