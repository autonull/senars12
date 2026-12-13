/**
 * UI-recorder keyframe capture settles (TODO21 area C harness). The
 * periodic/navigation ticks float `captureKeyframe`, whose screenshot/fs
 * failures were already caught internally (S79 audit) — but nothing
 * proved it hermetically, and a capture slower than the 5s interval
 * could overlap itself. The capture body is now extracted to
 * `captureKeyframeInto` over an injected page seam (fake-page harness),
 * and the interval rides the `periodic` substrate (skip-if-in-flight +
 * backstop catch). Public `captureKeyframe` still propagates nothing
 * the internal catch owns — screenshot failures settle as logged warns.
 */
import { promises as fs } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { UIRecorder, captureKeyframeInto, type UIRecorderState } from '../../observe/src/ui-recorder.js';
import { describe, expect, it } from 'vitest';

const OPTS = (bundleDir: string) => ({
  bundleDir,
  videoStartTime: 0,
  keyframeMarks: ['periodic'],
  maxFrames: 10,
});

const freshState = (bundleDir: string): UIRecorderState => ({
  videoPath: join(bundleDir, 'ui.webm'),
  tracePath: join(bundleDir, 'ui-trace.zip'),
  framesDir: join(bundleDir, 'frames'),
  frameHashes: [],
  frameCounter: 0,
  lastFrameHash: '',
  identicalFrameCount: 0,
  frameCaptureStop: null,
});

describe('ui-recorder keyframe capture (fake page harness)', () => {
  it('no page: settles immediately without capturing', async () => {
    const dir = await fs.mkdtemp(join(tmpdir(), 'ui-recorder-'));
    const state = freshState(dir);
    await expect(captureKeyframeInto(null, OPTS(dir), state, 'periodic')).resolves.toBeUndefined();
    expect(state.frameCounter).toBe(0);
  });

  it('screenshot failure settles (logged warn), never rejects', async () => {
    const dir = await fs.mkdtemp(join(tmpdir(), 'ui-recorder-'));
    await fs.mkdir(join(dir, 'frames'), { recursive: true });
    const state = freshState(dir);
    const page = {
      screenshot: async () => {
        throw new Error('screenshot boom');
      },
    };
    await expect(captureKeyframeInto(page, OPTS(dir), state, 'periodic')).resolves.toBeUndefined();
    expect(state.frameCounter).toBe(0);
  });

  it('successful capture writes the frame and records its hash', async () => {
    const dir = await fs.mkdtemp(join(tmpdir(), 'ui-recorder-'));
    await fs.mkdir(join(dir, 'frames'), { recursive: true });
    const state = freshState(dir);
    const page = { screenshot: async () => Buffer.from('fake-jpeg-bytes') };
    await captureKeyframeInto(page, OPTS(dir), state, 'periodic');
    expect(state.frameCounter).toBe(1);
    expect(state.frameHashes).toHaveLength(1);
    const written = await fs.readdir(join(dir, 'frames'));
    expect(written).toHaveLength(1);
  });

  it('public captureKeyframe with no page settles as a no-op', async () => {
    const dir = await fs.mkdtemp(join(tmpdir(), 'ui-recorder-'));
    const recorder = new UIRecorder(OPTS(dir));
    await expect(recorder.captureKeyframe('periodic')).resolves.toBeUndefined();
    expect(recorder.state.frameCounter).toBe(0);
  });
});
