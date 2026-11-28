import { promises as fs } from 'node:fs';
import { getLogger } from '../logger.js';
import { hashContent } from '../bundle.js';
import type { CognitiveEvent } from '@senars/schemas/cognitive-events';

const logger = getLogger('EventRecorder');

export interface EventRecorder {
  start(eventBus: any): void;
  stop(): Promise<void>;
  getEventSeq(): number;
  readEvents(): Promise<{ events: Array<{ seq: number; ts: number; event: any }>; eventDigest: string }>;
}

export function createEventRecorder(eventsFile: string): EventRecorder {
  let eventSeq = 0;
  let unsubscribe: (() => void) | null = null;

  return {
    start(eventBus: any): void {
      unsubscribe = eventBus.on('*', (e: CognitiveEvent) => {
        eventSeq++;
        fs.appendFile(eventsFile, JSON.stringify({ seq: eventSeq, ts: Date.now(), event: e }) + '\n')
          .catch((err) => logger.warn('Event write failed', { err }));
      });
    },

    async stop(): Promise<void> {
      unsubscribe?.();
      unsubscribe = null;
    },

    getEventSeq(): number { return eventSeq; },

    async readEvents(): Promise<{ events: Array<{ seq: number; ts: number; event: any }>; eventDigest: string }> {
      const content = await fs.readFile(eventsFile, 'utf-8').catch(() => '');
      const lines = content.trim().split('\n').filter(Boolean);
      const events = lines.map((l, i) => JSON.parse(l)).map((e, i) => ({ seq: i + 1, ts: Date.now(), event: e }));
      return { events, eventDigest: hashContent(content) };
    },
  };
}