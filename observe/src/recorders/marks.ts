import { promises as fs } from 'node:fs';
import { getLogger } from '../logger.js';
import type { Mark } from '../schema.js';

const logger = getLogger('MarkRecorder');

export interface MarkRecorder {
  start(eventBus: any, keyframeMarks: string[], onKeyframeMark: (markId: string) => void): void;
  stop(): Promise<void>;
  readMarks(): Promise<Mark[]>;
  getMarks(): Mark[];
}

export function createMarkRecorder(marksFile: string, castStartTime: number, videoStartTime: number): MarkRecorder {
  const marks: Mark[] = [];
  let unsubscribe: (() => void) | null = null;

  return {
    start(eventBus: any, keyframeMarks: string[], onKeyframeMark: (markId: string) => void): void {
      unsubscribe = eventBus.on('mark', (m: any) => {
        const mark: Mark = {
          id: m.id,
          label: m.label,
          t: Date.now(),
          castT: (Date.now() - castStartTime) / 1000,
          videoT: (Date.now() - videoStartTime) / 1000,
        };
        marks.push(mark);
        fs.appendFile(marksFile, JSON.stringify(mark) + '\n').catch((err) => logger.warn('Mark write failed', { err }));
        if (keyframeMarks.includes(mark.id)) onKeyframeMark(mark.id);
      });
    },

    async stop(): Promise<void> {
      unsubscribe?.();
      unsubscribe = null;
    },

    readMarks(): Promise<Mark[]> {
      return Promise.resolve([...marks]);
    },

    getMarks(): Mark[] { return [...marks]; },
  };
}