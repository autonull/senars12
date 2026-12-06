/**
 * CLI Recorder - Records terminal sessions in asciicast v2 format.
 *
 * Zero dependencies, captures stdin/stdout/stderr with timing.
 */

import { type ChildProcess, spawn } from 'node:child_process';
import { createWriteStream, type WriteStream, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

export interface AsciicastHeader {
  version: 2;
  width: number;
  height: number;
  timestamp: number;
  env?: Record<string, string>;
  title?: string;
}

export interface AsciicastEvent {
  time: number; // seconds since start
  type: 'o' | 'i' | 'r'; // output, input, resize
  data: string;
}

export interface CliRecordOptions {
  command: string;
  args: string[];
  outputPath: string;
  width?: number;
  height?: number;
  env?: Record<string, string>;
  title?: string;
  captureStdin?: boolean;
}

export interface CliRecordResult {
  outputPath: string;
  duration: number;
  eventCount: number;
  size: number;
}

function writeHeader(stream: WriteStream, header: AsciicastHeader): void {
  stream.write(JSON.stringify(header) + '\n');
}

function writeEvent(stream: WriteStream, event: AsciicastEvent): void {
  stream.write(JSON.stringify([event.time, event.type, event.data]) + '\n');
}

export async function recordCli(options: CliRecordOptions): Promise<CliRecordResult> {
  const {
    command,
    args,
    outputPath,
    width = 120,
    height = 40,
    env = {},
    title,
    captureStdin = false,
  } = options;

  const startTime = Date.now();
  const header: AsciicastHeader = {
    version: 2,
    width,
    height,
    timestamp: Math.floor(startTime / 1000),
    env: {
      ...process.env,
      ...env,
      TERM: 'xterm-256color',
      COLUMNS: String(width),
      LINES: String(height),
    },
    title,
  };

  const stream = createWriteStream(outputPath, { encoding: 'utf-8' });
  writeHeader(stream, header);

  let eventCount = 0;
  let lastOutputTime = 0;

  return new Promise((resolvePromise, reject) => {
    const child = spawn(command, args, {
      env: {
        ...process.env,
        ...env,
        TERM: 'xterm-256color',
        COLUMNS: String(width),
        LINES: String(height),
      },
      stdio: captureStdin ? ['pipe', 'pipe', 'pipe'] : ['ignore', 'pipe', 'pipe'],
    });

    const writeOutput = (data: Buffer, type: 'o' | 'i' = 'o'): void => {
      const now = (Date.now() - startTime) / 1000;
      const str = data.toString('utf-8');
      if (str.length > 0) {
        writeEvent(stream, { time: now, type, data: str });
        eventCount++;
        lastOutputTime = now;
      }
    };

    child.stdout?.on('data', (data) => writeOutput(data, 'o'));
    child.stderr?.on('data', (data) => writeOutput(data, 'o'));

    if (captureStdin && child.stdin) {
      process.stdin.on('data', (data) => {
        writeOutput(data, 'i');
        child.stdin?.write(data);
      });
    }

    child.on('error', (err) => {
      stream.end();
      reject(err);
    });

    child.on('close', async (code) => {
      const duration = (Date.now() - startTime) / 1000;
      stream.end(() => {
        // Use dynamic import to avoid require in ES module
        import('node:fs').then(({ statSync }) => {
          const stats = statSync(outputPath);
          resolvePromise({
            outputPath,
            duration,
            eventCount,
            size: stats.size,
          });
        });
      });
    });

    // Handle process termination
    const cleanup = () => {
      child.kill('SIGTERM');
      setTimeout(() => child.kill('SIGKILL'), 1000);
    };
    process.on('SIGINT', cleanup);
    process.on('SIGTERM', cleanup);
  });
}

export async function recordCliSimple(
  command: string,
  outputPath: string,
  options: Partial<CliRecordOptions> = {}
): Promise<CliRecordResult> {
  const [cmd, ...args] = command.split(' ');
  return recordCli({ command: cmd, args, outputPath, ...options });
}

/**
 * Parse an asciicast file and return events.
 */
export function parseAsciicast(filePath: string): {
  header: AsciicastHeader;
  events: AsciicastEvent[];
} {
  const { readFileSync } = require('node:fs');
  const content = readFileSync(filePath, 'utf-8');
  const lines = content.trim().split('\n');
  const header = JSON.parse(lines[0]);
  const events: AsciicastEvent[] = [];

  for (let i = 1; i < lines.length; i++) {
    const [time, type, data] = JSON.parse(lines[i]);
    events.push({ time, type, data });
  }

  return { header, events };
}

/**
 * Get the duration of an asciicast recording.
 */
export function getAsciicastDuration(filePath: string): number {
  const { events } = parseAsciicast(filePath);
  if (events.length === 0) return 0;
  return events[events.length - 1].time;
}
