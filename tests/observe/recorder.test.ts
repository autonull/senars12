import { appendFileSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Recorder } from '../../observe/src/recorders.js';

const fakeBus = () => {
  const handlers = new Map<string, (e: unknown) => void>();
  const bus = {
    on: (ev: string, cb: (e: unknown) => void) => {
      handlers.set(ev, cb);
      return () => {
        handlers.delete(ev);
      };
    },
  } as never;
  return { bus, handlers };
};

const setup = async () => {
  const bundleDir = mkdtempSync(join(tmpdir(), 'recorder-'));
  const { bus, handlers } = fakeBus();
  const recorder = new Recorder({
    bundleDir,
    surfaces: [],
    keyframeMarks: [],
    maxFrames: 1,
    lane: 'hermetic',
    eventBus: bus,
  });
  await recorder.start();
  return { bundleDir, recorder, emit: handlers.get('*')!, eventsFile: join(bundleDir, 'events.jsonl') };
};

/** Poll until the fire-and-forget append for `kind` has landed on disk. */
const waitForKind = async (file: string, kind: string): Promise<void> => {
  for (let i = 0; i < 200; i++) {
    try {
      if (readFileSync(file, 'utf8').includes(`"kind":"${kind}"`)) return;
    } catch {
      // Not written yet.
    }
    await new Promise((r) => setTimeout(r, 10));
  }
  throw new Error(`timed out waiting for "${kind}" in ${file}`);
};

const kindsOnDisk = (file: string): string[] =>
  readFileSync(file, 'utf8')
    .trim()
    .split('\n')
    .filter(Boolean)
    .map((l) => (JSON.parse(l) as { event: { event: { kind: string } } }).event.event.kind);

describe('Recorder stop', () => {
  it('flushes pending appends before reading back', async () => {
    const { recorder, emit, eventsFile } = await setup();
    emit({ kind: 'a' });
    emit({ kind: 'b' });
    const { manifest } = await recorder.stop();
    expect(manifest).toBeTruthy();
    expect(kindsOnDisk(eventsFile)).toEqual(expect.arrayContaining(['a', 'b']));
  });

  it('tolerates a torn final JSONL line', async () => {
    const { recorder, emit, eventsFile } = await setup();
    emit({ kind: 'a' });
    // A killed writer tears the tail only after appends cease: land the
    // pending append first, then tear. (S61 flake: sync-appending the torn
    // fragment while appends were still in flight glued the next line
    // onto it under load, and the glued line was dropped as torn.)
    await waitForKind(eventsFile, 'a');
    appendFileSync(eventsFile, '{"seq":3,"ts":1,"event":{"kind":"c');
    const { manifest } = await recorder.stop();
    expect(manifest).toBeTruthy();
    const kinds = kindsOnDisk(eventsFile);
    expect(kinds).toEqual(['a']);
    expect(kinds).not.toContain('c');
  });
});
