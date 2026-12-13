/**
 * MetacognitiveMonitor shutdown settles disposal failures (S82 audit).
 * `shutdown()` voided `disposeAll()`: an async teardown rejection floated
 * as an unhandled rejection (defeating disposeAll's surface-first-failure
 * design) and a sync teardown throw escaped `shutdown()` itself. Disposal
 * failures are now caught + logged at the shutdown seam; the state clears
 * still happen first and synchronously.
 */
import { MetacognitiveMonitor } from '@senars/cognitive/impls/MetacognitiveMonitor';
import { describe, expect, it } from 'vitest';

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

const monitorWith = (off: () => unknown): MetacognitiveMonitor =>
  new MetacognitiveMonitor({
    eventBus: { on: () => undefined, off },
  } as never);

describe('metacognitive shutdown settle (hermetic)', () => {
  it('survives a synchronously throwing unsubscribe teardown', () => {
    const monitor = monitorWith(() => {
      throw new Error('off boom');
    });
    expect(() => monitor.shutdown()).not.toThrow();
  });

  it('survives an asynchronously rejecting unsubscribe teardown', async () => {
    const monitor = monitorWith(() => Promise.reject(new Error('off async boom')));
    monitor.shutdown();
    await sleep(50); // pre-fix: unhandled rejection from the voided disposeAll
    expect(monitor.getReasoningTrace()).toEqual([]);
  });
});
