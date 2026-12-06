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
} from '../../src/bin/commands/demo/cli-record';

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
