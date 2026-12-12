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

describe('Recorder stop', () => {
  it('flushes pending appends and tolerates a torn final JSONL line', async () => {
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
    const emit = handlers.get('*')!;
    emit({ kind: 'a' });
    emit({ kind: 'b' });
    // Simulate a writer killed mid-append: torn final line in events.jsonl.
    appendFileSync(join(bundleDir, 'events.jsonl'), '{"seq":3,"ts":1,"event":{"kind":"c');
    const { manifest } = await recorder.stop();
    expect(manifest).toBeTruthy();
    const lines = readFileSync(join(bundleDir, 'events.jsonl'), 'utf8')
      .trim()
      .split('\n')
      .filter(Boolean);
    const kinds = lines.map(
      (l) => (JSON.parse(l) as { event: { event: { kind: string } } }).event.event.kind
    );
    expect(kinds).toEqual(expect.arrayContaining(['a', 'b']));
    expect(kinds).not.toContain('c');
  });
});
