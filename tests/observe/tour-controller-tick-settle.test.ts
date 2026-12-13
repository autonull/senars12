/**
 * Tour-controller periodic marks settle (TODO21 area C harness). The
 * mark timer floated `#capturePeriodicMark()` — a throwing recorder
 * capture escaped as an unhandled rejection (the recorder's internal
 * catch made this latent-only, S79). The timer now rides the `periodic`
 * substrate (skip-if-in-flight + backstop catch), and the recorder is
 * injectable (`recorderFactory`) so the tick path is provable with a
 * fake recorder: throwing captures settle per tick, later ticks keep
 * firing, and `stop()` disposes the timer.
 */
import { promises as fs } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { TourController } from '../../observe/src/tour-controller.js';
import type { UIRecorder } from '../../observe/src/ui-recorder.js';
import { describe, expect, it, vi } from 'vitest';

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

const fakeRecorder = (capture: () => Promise<void>): UIRecorder =>
  ({
    start: vi.fn(async () => undefined),
    captureKeyframe: vi.fn(capture),
    stop: vi.fn(async () => ({
      videoPath: '',
      tracePath: '',
      framesDir: '',
      frameHashes: [],
      frameCounter: 0,
      lastFrameHash: '',
      identicalFrameCount: 0,
      frameCaptureStop: null,
    })),
    state: {
      videoPath: '',
      tracePath: '',
      framesDir: '',
      frameHashes: [],
      frameCounter: 0,
      lastFrameHash: '',
      identicalFrameCount: 0,
      frameCaptureStop: null,
    },
  }) as unknown as UIRecorder;

describe('tour-controller periodic marks (fake recorder harness)', () => {
  it('throwing captures settle per tick and later ticks keep firing', async () => {
    const dir = await fs.mkdtemp(join(tmpdir(), 'tour-controller-'));
    const capture = vi.fn(async () => {
      throw new Error('capture boom');
    });
    const controller = new TourController({
      bundleDir: dir,
      program: {} as never,
      uiUrl: 'http://localhost:0',
      keyframeMarks: [],
      maxFrames: 10,
      captureIntervalMs: 10,
      recorderFactory: () => fakeRecorder(capture),
    });
    await controller.start();
    try {
      await sleep(150);
      // Pre-fix each tick floated an unhandled rejection (suite-level
      // failure); post-fix the substrate catches and ticks continue.
      expect(capture.mock.calls.length).toBeGreaterThan(2);
    } finally {
      await controller.stop().catch(() => undefined);
    }
  });

  it('stop() disposes the mark timer', async () => {
    const dir = await fs.mkdtemp(join(tmpdir(), 'tour-controller-'));
    const capture = vi.fn(async () => undefined);
    const controller = new TourController({
      bundleDir: dir,
      program: {} as never,
      uiUrl: 'http://localhost:0',
      keyframeMarks: [],
      maxFrames: 10,
      captureIntervalMs: 10,
      recorderFactory: () => fakeRecorder(capture),
    });
    await controller.start();
    await sleep(60);
    await controller.stop().catch(() => undefined);
    const callsAtStop = capture.mock.calls.length;
    await sleep(80);
    expect(capture.mock.calls.length).toBe(callsAtStop);
  });
});
