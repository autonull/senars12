/**
 * Telemetry sink interval ticks settle (S77 audit). Both buffered sinks
 * armed `setInterval(() => this.flush(), flushMs)` and dropped the
 * returned promise: a rejecting flush (file sink: mkdir/open/write
 * failure; console sink: unserializable event) escaped as an unhandled
 * rejection and crashed the host process mid-run. Ticks now catch and log
 * (the lemma-promotion pattern); direct `flush()`/`close()` calls still
 * propagate — only the unattended tick path swallows.
 */
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ConsoleTelemetrySink, FileTelemetrySink } from '@senars/faculties/judgment/telemetry';
import { describe, expect, it } from 'vitest';

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
const event = { type: 'judgment.start', timestamp: 0, eventId: 'e1', correlationId: 'c1' };

describe('telemetry sink ticks (hermetic)', () => {
  it('file sink tick survives an unwritable dir (mkdir/open failure)', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'senars-telemetry-'));
    try {
      const blocked = join(dir, 'blocked');
      await writeFile(blocked, 'x'); // the sink dir is a regular file: mkdir/open fail
      const sink = new FileTelemetrySink(blocked, 10);
      await sink.write(event as never);
      await sleep(120); // several ticks fail; pre-fix each is an unhandled rejection
      // Direct close still surfaces the flush failure (propagation unchanged).
      await expect(sink.close()).rejects.toThrow();
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('console sink tick survives an unserializable event', async () => {
    const sink = new ConsoleTelemetrySink(10);
    const circular: Record<string, unknown> = {};
    circular.self = circular;
    await sink.write(circular as never);
    await sleep(120); // tick stringifies the circular event and throws (caught post-fix)
    // Direct flush still propagates the serialization failure.
    await sink.write(circular as never);
    await expect(sink.flush()).rejects.toThrow();
    await sink.close();
  });
});
