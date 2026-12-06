/**
 * Tests for baseline management and diff functionality.
 */

import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { compareManifests } from '../../src/bin/commands/demo/diff';
import { loadManifest } from '../../src/bin/commands/demo/lib/manifest';

const TEST_DIR = join(tmpdir(), 'senars-baseline-test');

beforeEach(() => {
  mkdirSync(TEST_DIR, { recursive: true });
});

afterEach(() => {
  if (existsSync(TEST_DIR)) {
    rmSync(TEST_DIR, { recursive: true, force: true });
  }
});

function createManifest(
  overrides: Partial<{
    tourId: string;
    runId: string;
    durationMs: number;
    gitSha: string;
    artifacts: Record<string, string | undefined>;
    assertions: Array<{ id: string; pass: boolean; details: string; severity: string }>;
  }> = {}
) {
  return {
    tourId: 'arcade',
    runId: 'arcade-1234567890',
    recordedAt: new Date().toISOString(),
    durationMs: 120000,
    resolution: { width: 1280, height: 720 },
    fps: 30,
    draftMode: true,
    gitSha: 'abc123',
    artifacts: {
      cast: 'hash1',
      webm: 'hash2',
      mp4: 'hash3',
      trace: 'hash4',
      ...overrides.artifacts,
    },
    marks: [],
    steps: [],
    assertions: [
      { id: 'leaderboard-all-arms', pass: true, details: '3 arms visible', severity: 'error' },
      { id: 'decision-overlay-visible', pass: true, details: 'Overlay visible', severity: 'error' },
      { id: 'no-console-errors', pass: true, details: 'No errors', severity: 'warning' },
      ...(overrides.assertions ?? []),
    ],
    ...overrides,
  };
}

describe('Baseline Diff', () => {
  it('should detect no changes when manifests are identical', () => {
    const baseline = createManifest();
    const current = createManifest();

    const report = compareManifests(baseline, current);

    expect(report.assertions.every((a) => !a.changed)).toBe(true);
    expect(report.artifacts.every((a) => !a.changed)).toBe(true);
    expect(report.durationDeltaMs).toBe(0);
  });

  it('should detect assertion regression (pass -> fail)', () => {
    const baseline = createManifest();
    const current = createManifest({
      assertions: [
        { id: 'leaderboard-all-arms', pass: false, details: 'Only 2 arms', severity: 'error' },
        {
          id: 'decision-overlay-visible',
          pass: true,
          details: 'Overlay visible',
          severity: 'error',
        },
        { id: 'no-console-errors', pass: true, details: 'No errors', severity: 'warning' },
      ],
    });

    const report = compareManifests(baseline, current);

    const leaderboardAssertion = report.assertions.find((a) => a.id === 'leaderboard-all-arms');
    expect(leaderboardAssertion).toBeDefined();
    expect(leaderboardAssertion?.baseline).toBe(true);
    expect(leaderboardAssertion?.current).toBe(false);
    expect(leaderboardAssertion?.changed).toBe(true);
  });

  it('should detect assertion improvement (fail -> pass)', () => {
    const baseline = createManifest({
      assertions: [
        { id: 'leaderboard-all-arms', pass: false, details: 'Only 2 arms', severity: 'error' },
        {
          id: 'decision-overlay-visible',
          pass: true,
          details: 'Overlay visible',
          severity: 'error',
        },
        { id: 'no-console-errors', pass: true, details: 'No errors', severity: 'warning' },
      ],
    });
    const current = createManifest();

    const report = compareManifests(baseline, current);

    const leaderboardAssertion = report.assertions.find((a) => a.id === 'leaderboard-all-arms');
    expect(leaderboardAssertion?.baseline).toBe(false);
    expect(leaderboardAssertion?.current).toBe(true);
    expect(leaderboardAssertion?.changed).toBe(true);
  });

  it('should detect artifact hash changes', () => {
    const baseline = createManifest();
    const current = createManifest({
      artifacts: {
        cast: 'newhash1',
        webm: 'hash2',
        mp4: 'hash3',
        trace: 'hash4',
      },
    });

    const report = compareManifests(baseline, current);

    const castArtifact = report.artifacts.find((a) => a.name === 'cast');
    expect(castArtifact?.baseline).toBe('hash1');
    expect(castArtifact?.current).toBe('newhash1');
    expect(castArtifact?.changed).toBe(true);

    const webmArtifact = report.artifacts.find((a) => a.name === 'webm');
    expect(webmArtifact?.changed).toBe(false);
  });

  it('should detect duration changes', () => {
    const baseline = createManifest({ durationMs: 100000 });
    const current = createManifest({ durationMs: 120000 });

    const report = compareManifests(baseline, current);

    expect(report.durationDeltaMs).toBe(20000);
  });

  it('should handle missing assertions in current', () => {
    const baseline = createManifest();
    const current = createManifest({
      assertions: [
        { id: 'leaderboard-all-arms', pass: true, details: '3 arms visible', severity: 'error' },
        // decision-overlay-visible missing
      ],
    });

    const report = compareManifests(baseline, current);

    const missingAssertion = report.assertions.find((a) => a.id === 'decision-overlay-visible');
    expect(missingAssertion).toBeDefined();
    expect(missingAssertion?.baseline).toBe(true);
    expect(missingAssertion?.current).toBe(false);
    expect(missingAssertion?.changed).toBe(true);
  });

  it('should handle new assertions in current', () => {
    const baseline = createManifest();
    const current = createManifest({
      assertions: [
        { id: 'leaderboard-all-arms', pass: true, details: '3 arms visible', severity: 'error' },
        {
          id: 'decision-overlay-visible',
          pass: true,
          details: 'Overlay visible',
          severity: 'error',
        },
        { id: 'no-console-errors', pass: true, details: 'No errors', severity: 'warning' },
        { id: 'new-assertion', pass: true, details: 'New check', severity: 'error' },
      ],
    });

    const report = compareManifests(baseline, current);

    const newAssertion = report.assertions.find((a) => a.id === 'new-assertion');
    expect(newAssertion).toBeDefined();
    expect(newAssertion?.baseline).toBe(false);
    expect(newAssertion?.current).toBe(true);
    expect(newAssertion?.changed).toBe(true);
  });

  it('should include git SHAs in report', () => {
    const baseline = createManifest({ gitSha: 'aaa1111' });
    const current = createManifest({ gitSha: 'bbb2222' });

    const report = compareManifests(baseline, current);

    expect(report.gitShaBaseline).toBe('aaa1111');
    expect(report.gitShaCurrent).toBe('bbb2222');
  });
});

describe('loadManifest', () => {
  it('should load manifest from directory', async () => {
    const manifestDir = join(TEST_DIR, 'test-run', 'arcade');
    mkdirSync(manifestDir, { recursive: true });

    const manifest = createManifest({ runId: 'test-run' });
    writeFileSync(join(manifestDir, 'manifest.json'), JSON.stringify(manifest, null, 2));

    const loaded = await loadManifest(manifestDir);
    expect(loaded).not.toBeNull();
    expect(loaded?.runId).toBe('test-run');
    expect(loaded?.tourId).toBe('arcade');
  });

  it('should return null for missing manifest', async () => {
    const missingDir = join(TEST_DIR, 'missing');
    mkdirSync(missingDir, { recursive: true });

    const loaded = await loadManifest(missingDir);
    expect(loaded).toBeNull();
  });
});
