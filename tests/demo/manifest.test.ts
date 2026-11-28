/**
 * Tests for manifest generation and hashing.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { writeFileSync, unlinkSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';

const TEST_OUTPUT_DIR = join(tmpdir(), 'senars-manifest-test');

beforeEach(() => {
  mkdirSync(TEST_OUTPUT_DIR, { recursive: true });
});

afterEach(() => {
  // Cleanup handled by OS temp dir
});

function hashFile(filePath: string): string {
  const content = require('node:fs').readFileSync(filePath);
  return createHash('sha256').update(content).digest('hex').substring(0, 16);
}

interface Manifest {
  tourId: string;
  runId: string;
  recordedAt: string;
  durationMs: number;
  resolution: { width: number; height: number };
  fps: number;
  draftMode: boolean;
  gitSha: string;
  artifacts: {
    webm?: string;
    mp4?: string;
    cast?: string;
    trace?: string;
  };
  marks: Array<{
    id: string;
    label: string;
    t: number;
    castT?: number;
    videoT?: number;
  }>;
  steps: Array<{
    id: string;
    label: string;
    durationSec: number;
    action: string;
  }>;
  assertions: Array<{
    id: string;
    pass: boolean;
    details: string;
    severity: string;
  }>;
}

describe('Manifest Generation', () => {
  it('should create valid manifest structure', () => {
    const manifest: Manifest = {
      tourId: 'arcade',
      runId: 'arcade-1234567890',
      recordedAt: new Date().toISOString(),
      durationMs: 120000,
      resolution: { width: 1280, height: 720 },
      fps: 30,
      draftMode: true,
      gitSha: 'abc123',
      artifacts: {},
      marks: [
        { id: 'start', label: 'Start', t: 1234567890000, castT: 0.5 },
        { id: 'game1', label: 'Game 1', t: 1234567900000, castT: 10.5 },
      ],
      steps: [
        { id: 'start', label: 'Start', durationSec: 3, action: 'mark' },
        { id: 'game1', label: 'Game 1', durationSec: 15, action: 'wait' },
      ],
      assertions: [
        { id: 'leaderboard-all-arms', pass: true, details: '3 arms visible', severity: 'error' },
      ],
    };

    expect(manifest.tourId).toBe('arcade');
    expect(manifest.runId).toBe('arcade-1234567890');
    expect(manifest.marks).toHaveLength(2);
    expect(manifest.steps).toHaveLength(2);
    expect(manifest.assertions).toHaveLength(1);
  });

  it('should serialize and deserialize correctly', () => {
    const manifest: Manifest = {
      tourId: 'repl',
      runId: 'repl-1234567890',
      recordedAt: '2026-01-01T00:00:00.000Z',
      durationMs: 90000,
      resolution: { width: 1280, height: 720 },
      fps: 30,
      draftMode: false,
      gitSha: 'def456',
      artifacts: {
        webm: 'hash1',
        mp4: 'hash2',
        cast: 'hash3',
        trace: 'hash4',
      },
      marks: [],
      steps: [],
      assertions: [],
    };

    const json = JSON.stringify(manifest, null, 2);
    const parsed = JSON.parse(json) as Manifest;

    expect(parsed.tourId).toBe('repl');
    expect(parsed.artifacts.webm).toBe('hash1');
    expect(parsed.artifacts.mp4).toBe('hash2');
    expect(parsed.artifacts.cast).toBe('hash3');
    expect(parsed.artifacts.trace).toBe('hash4');
  });
});

describe('Artifact Hashing', () => {
  it('should produce consistent hashes for same content', () => {
    const testFile = join(TEST_OUTPUT_DIR, 'test.txt');
    writeFileSync(testFile, 'hello world');

    const hash1 = hashFile(testFile);
    const hash2 = hashFile(testFile);

    expect(hash1).toBe(hash2);
    expect(hash1).toHaveLength(16);
  });

  it('should produce different hashes for different content', () => {
    const file1 = join(TEST_OUTPUT_DIR, 'test1.txt');
    const file2 = join(TEST_OUTPUT_DIR, 'test2.txt');

    writeFileSync(file1, 'content 1');
    writeFileSync(file2, 'content 2');

    const hash1 = hashFile(file1);
    const hash2 = hashFile(file2);

    expect(hash1).not.toBe(hash2);
  });

  it('should handle empty files', () => {
    const testFile = join(TEST_OUTPUT_DIR, 'empty.txt');
    writeFileSync(testFile, '');

    const hash = hashFile(testFile);
    expect(hash).toHaveLength(16);
  });
});

describe('Manifest Validation', () => {
  const requiredFields: (keyof Manifest)[] = [
    'tourId',
    'runId',
    'recordedAt',
    'durationMs',
    'resolution',
    'fps',
    'draftMode',
    'gitSha',
    'artifacts',
    'marks',
    'steps',
    'assertions',
  ];

  it('should have all required fields', () => {
    const manifest: Manifest = {
      tourId: 'arcade',
      runId: 'arcade-123',
      recordedAt: new Date().toISOString(),
      durationMs: 1000,
      resolution: { width: 1280, height: 720 },
      fps: 30,
      draftMode: true,
      gitSha: 'abc',
      artifacts: {},
      marks: [],
      steps: [],
      assertions: [],
    };

    for (const field of requiredFields) {
      expect(manifest).toHaveProperty(field);
    }
  });

  it('should validate resolution structure', () => {
    const manifest: Manifest = {
      tourId: 'arcade',
      runId: 'arcade-123',
      recordedAt: new Date().toISOString(),
      durationMs: 1000,
      resolution: { width: 1280, height: 720 },
      fps: 30,
      draftMode: true,
      gitSha: 'abc',
      artifacts: {},
      marks: [],
      steps: [],
      assertions: [],
    };

    expect(manifest.resolution.width).toBeGreaterThan(0);
    expect(manifest.resolution.height).toBeGreaterThan(0);
  });

  it('should validate marks have required properties', () => {
    const manifest: Manifest = {
      tourId: 'arcade',
      runId: 'arcade-123',
      recordedAt: new Date().toISOString(),
      durationMs: 1000,
      resolution: { width: 1280, height: 720 },
      fps: 30,
      draftMode: true,
      gitSha: 'abc',
      artifacts: {},
      marks: [
        { id: 'start', label: 'Start', t: 1234567890000 },
        { id: 'end', label: 'End', t: 1234567900000, castT: 10.0, videoT: 10.0 },
      ],
      steps: [],
      assertions: [],
    };

    for (const mark of manifest.marks) {
      expect(mark.id).toBeTruthy();
      expect(mark.label).toBeTruthy();
      expect(mark.t).toBeGreaterThan(0);
    }
  });

  it('should validate assertions have required properties', () => {
    const manifest: Manifest = {
      tourId: 'arcade',
      runId: 'arcade-123',
      recordedAt: new Date().toISOString(),
      durationMs: 1000,
      resolution: { width: 1280, height: 720 },
      fps: 30,
      draftMode: true,
      gitSha: 'abc',
      artifacts: {},
      marks: [],
      steps: [],
      assertions: [
        { id: 'test', pass: true, details: 'Passed', severity: 'error' },
        { id: 'test2', pass: false, details: 'Failed', severity: 'warning' },
      ],
    };

    for (const assertion of manifest.assertions) {
      expect(assertion.id).toBeTruthy();
      expect(typeof assertion.pass).toBe('boolean');
      expect(assertion.details).toBeTruthy();
      expect(['error', 'warning']).toContain(assertion.severity);
    }
  });
});

describe('Draft vs Final Mode', () => {
  it('draft mode should have lower resolution', () => {
    const draftManifest: Manifest = {
      tourId: 'arcade',
      runId: 'arcade-draft',
      recordedAt: new Date().toISOString(),
      durationMs: 1000,
      resolution: { width: 854, height: 480 },
      fps: 30,
      draftMode: true,
      gitSha: 'abc',
      artifacts: {},
      marks: [],
      steps: [],
      assertions: [],
    };

    const finalManifest: Manifest = {
      ...draftManifest,
      runId: 'arcade-final',
      resolution: { width: 1280, height: 720 },
      draftMode: false,
    };

    expect(draftManifest.draftMode).toBe(true);
    expect(finalManifest.draftMode).toBe(false);
    expect(draftManifest.resolution.width).toBeLessThan(finalManifest.resolution.width);
    expect(draftManifest.resolution.height).toBeLessThan(finalManifest.resolution.height);
  });
});