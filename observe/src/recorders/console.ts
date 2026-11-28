import { getLogger } from '../logger.js';

const logger = getLogger('ConsoleRecorder');

export interface ConsoleRecorder {
  start(): Promise<void>;
  stop(): Promise<void>;
  writeCast(time: number, type: 'o' | 'i', data: string): void;
}

export function createConsoleRecorder(castFile: string, castStartTime: number): ConsoleRecorder {
  let pty: any = null;

  return {
    async start(): Promise<void> {
      try {
        const { spawn } = await import('node-pty');
        pty = spawn('bash', [], {
          name: 'xterm-color',
          cols: 120,
          rows: 32,
          cwd: process.cwd(),
          env: { ...process.env, TERM: 'xterm-color' },
        });
        pty.onData((data: string) => this.writeCast((Date.now() - castStartTime) / 1000, 'o', data));
        pty.onExit(() => logger.debug('Console PTY exited'));
      } catch (e) {
        logger.warn('Failed to start console recording', { error: e });
      }
    },

    async stop(): Promise<void> {
      pty?.kill();
      pty = null;
    },

    writeCast(time: number, type: 'o' | 'i', data: string): void {
      // This will be overridden by the main recorder to write to file
      // Using a callback pattern
      (this as any).onWriteCast?.(time, type, data);
    },
  };
}

export function attachConsoleWriter(
  recorder: ConsoleRecorder,
  writeFn: (time: number, type: 'o' | 'i', data: string) => void
): void {
  (recorder as any).onWriteCast = writeFn;
}