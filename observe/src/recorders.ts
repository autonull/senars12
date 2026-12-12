import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import type { EventBus } from '@senars/events';
import { createHash } from 'crypto';
import { hashContent, hashShort, writeBundle } from './bundle.js';
import { ConsoleRecorder } from './console-recorder.js';
import { getLogger } from './logger.js';
import type { FrameHash, Manifest, Mark } from './schema.js';
import { UIRecorder } from './ui-recorder.js';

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
  #eventsFile: string;
  #marksFile: string;

  #consoleRecorder: ConsoleRecorder | null = null;
  #uiRecorder: UIRecorder | null = null;

  #castStartTime: number;
  #videoStartTime: number;

  #eventSeq = 0;
  #unsubscribeEvents: (() => void) | null = null;
  #unsubscribeMarks: (() => void) | null = null;
  /** Fire-and-forget appends in flight; `stop()` flushes these before reading back. */
  #pendingWrites = new Set<Promise<unknown>>();

  #append(file: string, data: string, what: string): void {
    const pending = fs
      .appendFile(file, data)
      .catch((err: unknown) => logger.warn(`${what} write failed`, { err }));
    this.#pendingWrites.add(pending);
    void pending.finally(() => {
      this.#pendingWrites.delete(pending);
    });
  }

  #marks: Mark[] = [];

  constructor(options: RecorderOptions) {
    this.#options = options;
    this.#eventsFile = join(options.bundleDir, 'events.jsonl');
    this.#marksFile = join(options.bundleDir, 'marks.jsonl');
    this.#castStartTime = Date.now();
    this.#videoStartTime = Date.now();
  }

  async start(): Promise<void> {
    const { surfaces, keyframeMarks, maxFrames, lane, uiUrl, eventBus, bundleDir } = this.#options;

    if (surfaces.includes('console')) {
      this.#consoleRecorder = new ConsoleRecorder({
        bundleDir,
        castStartTime: this.#castStartTime,
      });
      await this.#consoleRecorder.start();
    }

    if (surfaces.includes('ui')) {
      this.#uiRecorder = new UIRecorder({
        bundleDir,
        videoStartTime: this.#videoStartTime,
        keyframeMarks,
        maxFrames,
        uiUrl,
      });
      await this.#uiRecorder.start();
    }

    this.#startEventRecording(eventBus);
    this.#startMarkRecording();
  }

  #startEventRecording(eventBus: EventBus): void {
    this.#unsubscribeEvents = eventBus.on('*', (e: any) => {
      this.#eventSeq++;
      this.#append(
        this.#eventsFile,
        JSON.stringify({ seq: this.#eventSeq, ts: Date.now(), event: e }) + '\n',
        'Event'
      );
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
      this.#append(this.#marksFile, `${JSON.stringify(mark)}\n`, 'Mark');
      this.#uiRecorder?.captureKeyframe(mark.id);
    });
  }

  async stop(): Promise<{ manifest: Manifest; eventDigest: string }> {
    await this.#consoleRecorder?.stop();
    const uiState = await this.#uiRecorder?.stop();

    this.#unsubscribeEvents?.();
    this.#unsubscribeEvents = null;
    this.#unsubscribeMarks?.();
    this.#unsubscribeMarks = null;
    await Promise.allSettled(this.#pendingWrites);

    const { events, eventDigest } = await this.#readEvents();
    const frameHashes = uiState?.frameHashes ?? [];

    const manifest = await this.#buildManifest(
      this.#marks,
      frameHashes,
      eventDigest,
      this.#eventSeq
    );

    await writeBundle({
      bundleDir: this.#options.bundleDir,
      manifest,
      marks: this.#marks,
      frames: frameHashes,
      events,
    });

    return { manifest, eventDigest };
  }

  async #readEvents(): Promise<{
    events: Array<{ seq: number; ts: number; event: any }>;
    eventDigest: string;
  }> {
    const content = await fs.readFile(this.#eventsFile, 'utf-8').catch(() => '');
    const lines = content.trim().split('\n').filter(Boolean);
    // A writer killed mid-append tears the tail line; drop unparseable
    // lines (warned) rather than failing the whole bundle read.
    const parsed: any[] = [];
    let dropped = 0;
    for (const l of lines) {
      try {
        parsed.push(JSON.parse(l));
      } catch {
        dropped++;
      }
    }
    if (dropped > 0) logger.warn('Dropped unparseable event lines', { dropped });
    const events = parsed.map((e: any, i: number) => ({ seq: i + 1, ts: Date.now(), event: e }));
    return { events, eventDigest: hashContent(content) };
  }

  async #buildManifest(
    marks: Mark[],
    frameHashes: FrameHash[],
    eventDigest: string,
    eventSeq: number
  ): Promise<Manifest> {
    const artifactHashes = {
      'console.cast': await this.#hashFile(join(this.#options.bundleDir, 'console.cast')),
      'ui.webm': await this.#hashFile(join(this.#options.bundleDir, 'ui.webm')),
      'ui-trace.zip': await this.#hashFile(join(this.#options.bundleDir, 'ui-trace.zip')),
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
      return createHash('sha256')
        .update(await fs.readFile(path))
        .digest('hex');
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
