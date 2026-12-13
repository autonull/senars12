/**
 * CLI Recorder - Records terminal sessions in asciicast v2 format.
 *
 * Zero dependencies, captures stdin/stdout/stderr with timing.
 */

import { spawn } from 'node:child_process';
import { createWriteStream, type WriteStream } from 'node:fs';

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

    // The recording settles exactly once and detaches its process-level
    // listeners on settle (S74 audit): previously the asciicast stream had
    // no 'error' listener (an unwritable outputPath crashed the host
    // instead of rejecting), the stdin/signal listeners leaked per
    // recording, and a spawn 'error' followed by 'close' double-settled.
    let settled = false;
    const onStdinData = (data: Buffer) => {
      writeOutput(data, 'i');
      child.stdin?.write(data);
    };
    // Handle process termination
    const cleanup = () => {
      child.kill('SIGTERM');
      setTimeout(() => child.kill('SIGKILL'), 1000);
    };
    const detach = () => {
      if (captureStdin) process.stdin.off('data', onStdinData);
      process.off('SIGINT', cleanup);
      process.off('SIGTERM', cleanup);
    };
    const settleReject = (err: Error) => {
      if (settled) return;
      settled = true;
      detach();
      stream.end();
      reject(err);
    };

    stream.on('error', settleReject);

    if (captureStdin && child.stdin) {
      // Forwarded input still flushing when the recorded program exits
      // fails EPIPE on the child stdin stream — unhandled it crashes the
      // recorder instead of settling on close (S72/S73 stdin-settle class).
      child.stdin.on('error', () => undefined);
      process.stdin.on('data', onStdinData);
    }

    child.on('error', settleReject);

    child.on('close', () => {
      if (settled) return;
      settled = true;
      detach();
      const duration = (Date.now() - startTime) / 1000;
      stream.end(() => {
        // Use dynamic import to avoid require in ES module
        import('node:fs').then(
          ({ statSync }) => {
            try {
              const stats = statSync(outputPath);
              resolvePromise({
                outputPath,
                duration,
                eventCount,
                size: stats.size,
              });
            } catch (err) {
              reject(err instanceof Error ? err : new Error(String(err)));
            }
          },
          (err: unknown) => reject(err instanceof Error ? err : new Error(String(err)))
        );
      });
    });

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
