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
  #stdoutHandler: ((data: Buffer | string) => void) | null = null;
  #stderrHandler: ((data: Buffer | string) => void) | null = null;
  #fallbackMode = false;

  constructor(options: ConsoleRecorderOptions) {
    this.#options = options;
    this.#castFile = join(options.bundleDir, 'console.cast');
  }

  async start(): Promise<void> {
    // Try PTY first for full terminal capture
    try {
      const { spawn } = await import('node-pty');
      this.#pty = spawn('bash', [], {
        name: 'xterm-color',
        cols: 120,
        rows: 32,
        cwd: process.cwd(),
        env: { ...process.env, TERM: 'xterm-color' },
      });
      this.#pty.onData((data: string) =>
        this.#writeCast((Date.now() - this.#options.castStartTime) / 1000, 'o', data)
      );
      this.#pty.onExit(() => logger.debug('Console PTY exited'));
      logger.debug('Console PTY started successfully');
      return;
    } catch (e) {
      logger.warn('PTY unavailable, falling back to stdout/stderr capture', {
        reason: describePTYFailure(e),
      });
    }

    // Fallback: capture process stdout/stderr
    this.#fallbackMode = true;
    this.#stdoutHandler = (data: Buffer | string) =>
      this.#writeCast((Date.now() - this.#options.castStartTime) / 1000, 'o', data.toString());
    this.#stderrHandler = (data: Buffer | string) =>
      this.#writeCast(
        (Date.now() - this.#options.castStartTime) / 1000,
        'o',
        `[stderr] ${data.toString()}`
      );

    process.stdout.on('data', this.#stdoutHandler);
    process.stderr.on('data', this.#stderrHandler);

    logger.debug('Console fallback recorder started');
  }

  #writeCast(time: number, type: 'o' | 'i', data: string): void {
    fs.appendFile(this.#castFile, JSON.stringify([time, type, data]) + '\n').catch((err: unknown) =>
      logger.warn('Cast write failed', { err })
    );
  }

  async stop(): Promise<void> {
    if (this.#pty) {
      this.#pty.kill();
      this.#pty = null;
    }

    if (this.#fallbackMode) {
      if (this.#stdoutHandler) process.stdout.off('data', this.#stdoutHandler);
      if (this.#stderrHandler) process.stderr.off('data', this.#stderrHandler);
      this.#stdoutHandler = null;
      this.#stderrHandler = null;
      this.#fallbackMode = false;
    }
  }
}

/**
 * The first line of a failed native import. The fallback is expected, so a
 * require stack in a recorded take is noise, not evidence.
 */
export function describePTYFailure(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return message.split('\n')[0]?.trim() || 'unknown';
}

/**
 * Check if node-pty is available
 */
export async function isPTYAvailable(): Promise<boolean> {
  try {
    await import('node-pty');
    return true;
  } catch {
    return false;
  }
}
