import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import { getLogger } from './logger.js';

const logger = getLogger('ConsoleRecorder');

export interface ConsoleRecorderOptions {
  bundleDir: string;
  castStartTime: number;
}

export class ConsoleRecorder {
  #options: ConsoleRecorderOptions;
  #castFile: string;
  #pty: any = null;

  constructor(options: ConsoleRecorderOptions) {
    this.#options = options;
    this.#castFile = join(options.bundleDir, 'console.cast');
  }

  async start(): Promise<void> {
    try {
      const { spawn } = await import('node-pty');
      this.#pty = spawn('bash', [], {
        name: 'xterm-color',
        cols: 120,
        rows: 32,
        cwd: process.cwd(),
        env: { ...process.env, TERM: 'xterm-color' },
      });
      this.#pty.onData((data: string) => this.#writeCast((Date.now() - this.#options.castStartTime) / 1000, 'o', data));
      this.#pty.onExit(() => logger.debug('Console PTY exited'));
    } catch (e) {
      logger.warn('Failed to start console recording', { error: e });
    }
  }

  #writeCast(time: number, type: 'o' | 'i', data: string): void {
    fs.appendFile(this.#castFile, JSON.stringify([time, type, data]) + '\n')
      .catch((err: unknown) => logger.warn('Cast write failed', { err }));
  }

  async stop(): Promise<void> {
    if (this.#pty) {
      this.#pty.kill();
      this.#pty = null;
    }
  }
}