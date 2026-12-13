/**
 * Tests for CLI recorder (asciicast v2 format).
 */

import { existsSync, mkdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  getAsciicastDuration,
  parseAsciicast,
  recordCli,
} from '@senars/bin/commands/demo/cli-record';

const TEST_OUTPUT_DIR = join(tmpdir(), 'senars-demo-test');

beforeEach(() => {
  mkdirSync(TEST_OUTPUT_DIR, { recursive: true });
});

afterEach(() => {
  // Cleanup handled by OS temp dir
});

describe('recordCli', () => {
  it('should record a simple command and produce valid asciicast', async () => {
    const outputPath = join(TEST_OUTPUT_DIR, 'test.cast');

    const result = await recordCli({
      command: 'echo',
      args: ['hello world'],
      outputPath,
      width: 80,
      height: 24,
      title: 'Test Recording',
    });

    expect(result.outputPath).toBe(outputPath);
    expect(result.duration).toBeGreaterThan(0);
    expect(result.eventCount).toBeGreaterThan(0);
    expect(result.size).toBeGreaterThan(0);
    expect(existsSync(outputPath)).toBe(true);
  });

  it('should produce valid asciicast v2 format', async () => {
    const outputPath = join(TEST_OUTPUT_DIR, 'test-format.cast');

    await recordCli({
      command: 'echo',
      args: ['test'],
      outputPath,
    });

    const { header, events } = parseAsciicast(outputPath);

    expect(header.version).toBe(2);
    expect(header.width).toBe(120);
    expect(header.height).toBe(40);
    expect(header.timestamp).toBeGreaterThan(0);
    expect(events.length).toBeGreaterThan(0);

    // Check event format
    for (const event of events) {
      expect(event.time).toBeGreaterThanOrEqual(0);
      expect(['o', 'i', 'r']).toContain(event.type);
      expect(typeof event.data).toBe('string');
    }
  });

  it('should capture stdout output', async () => {
    const outputPath = join(TEST_OUTPUT_DIR, 'test-stdout.cast');

    await recordCli({
      command: 'printf',
      args: ['hello\nworld\n'],
      outputPath,
    });

    const { events } = parseAsciicast(outputPath);
    const outputEvents = events.filter((e) => e.type === 'o');
    const outputText = outputEvents.map((e) => e.data).join('');

    expect(outputText).toContain('hello');
    expect(outputText).toContain('world');
  });

  it('should reject (not crash) when the output stream cannot be opened (S74 audit)', async () => {
    // recordCli attached no 'error' listener to the asciicast write stream:
    // an unwritable outputPath emitted an unhandled stream 'error' and
    // crashed the host process instead of rejecting the recording.
    await expect(
      recordCli({
        command: 'echo',
        args: ['hello'],
        outputPath: join(TEST_OUTPUT_DIR, 'no-such-dir', 'out.cast'),
      })
    ).rejects.toThrow();
  });

  it('should detach process listeners when recording settles (S74 audit)', async () => {
    // The stdin-forwarding and signal handlers were never removed: every
    // recording leaked a process.stdin 'data' listener (forwarding to a
    // dead child and an ended stream forever) plus SIGINT/SIGTERM handlers
    // retaining the dead child.
    const before = {
      stdin: process.stdin.listenerCount('data'),
      sigint: process.listenerCount('SIGINT'),
      sigterm: process.listenerCount('SIGTERM'),
    };
    const result = await recordCli({
      command: 'node',
      args: ['-e', 'process.exit(0);'],
      outputPath: join(TEST_OUTPUT_DIR, 'detach.cast'),
      captureStdin: true,
    });
    expect(result.size).toBeGreaterThan(0);
    expect(process.stdin.listenerCount('data')).toBe(before.stdin);
    expect(process.listenerCount('SIGINT')).toBe(before.sigint);
    expect(process.listenerCount('SIGTERM')).toBe(before.sigterm);
  });

  it('should swallow stdin EPIPE when the recorded child dies mid-forward (S74 audit)', async () => {
    // With captureStdin, forwarded input was written with no 'error'
    // listener on the child stdin stream: input still flushing when the
    // recorded program exits fails EPIPE as an unhandled stream 'error',
    // crashing the recorder instead of settling on the child's close.
    const recording = recordCli({
      command: 'node',
      args: ['-e', 'setTimeout(() => process.exit(3), 250);'],
      outputPath: join(TEST_OUTPUT_DIR, 'epipe.cast'),
      captureStdin: true,
    });
    await new Promise((r) => setTimeout(r, 60));
    process.stdin.emit('data', Buffer.alloc(1_000_000, 120));
    const result = await recording;
    expect(result.size).toBeGreaterThan(0);
  });
});

describe('parseAsciicast', () => {
  it('should parse valid asciicast file', () => {
    const testCast = join(TEST_OUTPUT_DIR, 'parse-test.cast');
    const content = `{"version":2,"width":80,"height":24,"timestamp":1234567890}
[0.1,"o","hello"]
[0.2,"o"," world"]
[0.3,"i","test"]
`;
    writeFileSync(testCast, content);

    const { header, events } = parseAsciicast(testCast);

    expect(header.version).toBe(2);
    expect(header.width).toBe(80);
    expect(events).toHaveLength(3);
    expect(events[0]).toEqual({ time: 0.1, type: 'o', data: 'hello' });
    expect(events[1]).toEqual({ time: 0.2, type: 'o', data: ' world' });
    expect(events[2]).toEqual({ time: 0.3, type: 'i', data: 'test' });
  });
});

describe('getAsciicastDuration', () => {
  it('should return duration from last event', () => {
    const testCast = join(TEST_OUTPUT_DIR, 'duration-test.cast');
    const content = `{"version":2,"width":80,"height":24,"timestamp":1234567890}
[0.1,"o","a"]
[1.5,"o","b"]
[2.0,"o","c"]
`;
    writeFileSync(testCast, content);

    const duration = getAsciicastDuration(testCast);
    expect(duration).toBe(2.0);
  });

  it('should return 0 for empty recording', () => {
    const testCast = join(TEST_OUTPUT_DIR, 'empty-test.cast');
    const content = `{"version":2,"width":80,"height":24,"timestamp":1234567890}
`;
    writeFileSync(testCast, content);

    const duration = getAsciicastDuration(testCast);
    expect(duration).toBe(0);
  });
});
