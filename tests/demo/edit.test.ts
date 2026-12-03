import { describe, expect, it } from 'vitest';
import { buildTrimArgs, computeTrimBounds } from '../../src/bin/commands/demo/edit';
import type { Manifest } from '../../src/bin/commands/demo/lib/types';

const manifest = (videoMarks: Array<number | undefined>): Manifest => ({
  tourId: 'observe',
  runId: 'observe-1',
  recordedAt: '2026-12-03T00:00:00.000Z',
  durationMs: 50000,
  resolution: { width: 1280, height: 720 },
  fps: 60,
  draftMode: false,
  gitSha: 'abc123',
  artifacts: { webm: 'hash' },
  marks: videoMarks.map((videoT, i) => ({
    id: `mark-${i}`,
    label: `Mark ${i}`,
    t: 1000 + i,
    videoT,
  })),
  steps: [],
  assertions: [],
});

describe('computeTrimBounds', () => {
  it('pads the first and last video mark', () => {
    expect(computeTrimBounds(manifest([2, 4]))).toEqual({
      startSec: 1.75,
      endSec: 4.5,
    });
  });

  it('clamps a first mark inside the lead-in', () => {
    expect(computeTrimBounds(manifest([0.1, 3]))?.startSec).toBe(0);
  });

  it('needs two video marks', () => {
    expect(computeTrimBounds(manifest([2]))).toBeNull();
    expect(computeTrimBounds(manifest([undefined, undefined]))).toBeNull();
  });
});

describe('buildTrimArgs', () => {
  it('encodes the trimmed window at the requested rate', () => {
    const args = buildTrimArgs('in.webm', 'out.mp4', { startSec: 1.75, endSec: 4.5 }, 60);

    expect(args).toEqual([
      '-y',
      '-i',
      'in.webm',
      '-ss',
      '1.750',
      '-to',
      '4.500',
      '-vf',
      'fps=60',
      '-c:v',
      'libx264',
      '-crf',
      '23',
      '-preset',
      'medium',
      '-movflags',
      '+faststart',
      '-an',
      'out.mp4',
    ]);
  });
});
