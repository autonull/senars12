import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import { EventBus } from '@senars/events/event-bus';
import { getLogger } from '../logger.js';
import { writeBundle } from '../bundle.js';
import type { Manifest, Mark } from '../schema.js';
import { createConsoleRecorder, attachConsoleWriter } from './console.js';
import { createUIRecorder } from './ui.js';
import { createEventRecorder } from './events.js';
import { createMarkRecorder } from './marks.js';
import { createFrameRecorder } from './frames.js';
import { buildManifest } from './manifest.js';
import { hashContent } from '../bundle.js';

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

  #consoleRecorder: Awaited<ReturnType<typeof createConsoleRecorder>>;
  #uiRecorder: Awaited<ReturnType<typeof createUIRecorder>>;
  #eventRecorder: ReturnType<typeof createEventRecorder>;
  #markRecorder: ReturnType<typeof createMarkRecorder>;
  #frameRecorder: ReturnType<typeof createFrameRecorder>;

  constructor(options: RecorderOptions) {
    this.#options = options;
    this.#castFile = join(options.bundleDir, 'console.cast');
    this.#eventsFile = join(options.bundleDir, 'events.jsonl');
    this.#marksFile = join(options.bundleDir, 'marks.jsonl');
    this.#framesDir = join(options.bundleDir, 'frames');
    this.#castStartTime = Date.now();
    this.#videoStartTime = Date.now();

    this.#consoleRecorder = createConsoleRecorder(this.#castFile, this.#castStartTime);
    this.#uiRecorder = createUIRecorder(options.bundleDir, options.maxFrames, options.keyframeMarks, this.#onFrameCapture.bind(this));
    this.#eventRecorder = createEventRecorder(this.#eventsFile);
    this.#markRecorder = createMarkRecorder(this.#marksFile, this.#castStartTime, this.#videoStartTime);
    this.#frameRecorder = createFrameRecorder(this.#framesDir, options.maxFrames);
  }

  async start(): Promise<void> {
    await fs.mkdir(this.#framesDir, { recursive: true });

    attachConsoleWriter(this.#consoleRecorder, this.#writeCast.bind(this));

    await Promise.all([
      this.#options.surfaces.includes('console') ? this.#consoleRecorder.start() : Promise.resolve(),
      this.#options.surfaces.includes('ui') ? this.#uiRecorder.start(this.#options.bundleDir, this.#options.uiUrl) : Promise.resolve(),
    ]);

    this.#eventRecorder.start(this.#options.eventBus);
    this.#markRecorder.start(this.#options.eventBus, this.#options.keyframeMarks, this.#onKeyframeMark.bind(this));
  }

  #writeCast(time: number, type: 'o' | 'i', data: string): void {
    fs.appendFile(this.#castFile, JSON.stringify([time, type, data]) + '\n')
      .catch((err) => logger.warn('Cast write failed', { err }));
  }

  #onKeyframeMark(markId: string): void {
    this.#frameRecorder.capture(markId, this.#uiRecorder.getPage());
  }

  async #onFrameCapture(markId: string): Promise<void> {
    // Frame captured by frame recorder
  }

  async stop(): Promise<{ manifest: Manifest; eventDigest: string }> {
    await this.#consoleRecorder.stop();
    await this.#uiRecorder.stop();
    await this.#eventRecorder.stop();
    await this.#markRecorder.stop();

    const marks = await this.#markRecorder.readMarks();
    const { events, eventDigest } = await this.#eventRecorder.readEvents();
    const frameHashes = this.#frameRecorder.getFrames();

    const manifest = await buildManifest(
      {
        bundleDir: this.#options.bundleDir,
        lane: this.#options.lane,
        castFile: this.#castFile,
        videoPath: this.#uiRecorder.getVideoPath(),
        tracePath: this.#uiRecorder.getTracePath(),
      },
      marks,
      frameHashes,
      eventDigest,
      this.#eventRecorder.getEventSeq(),
      this.#options.bundleDir.split('/').pop() ?? 'unknown'
    );

    await writeBundle({
      bundleDir: this.#options.bundleDir,
      manifest,
      marks,
      frames: frameHashes,
      events,
    });

    return { manifest, eventDigest };
  }

  getEventSeq(): number {
    return this.#eventRecorder.getEventSeq();
  }
}

export async function createRecorder(options: RecorderOptions): Promise<Recorder> {
  const recorder = new Recorder(options);
  await recorder.start();
  return recorder;
}