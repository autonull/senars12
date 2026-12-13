/**
 * ContractMonitor interval tick settles (S77 audit). `start()` armed
 * `setInterval(async () => { await this.checkAndHandle(...) })` with no
 * catch: a throwing registry check escaped as an unhandled rejection and
 * crashed the host process. Violation handlers were already individually
 * guarded; the tick now catches and logs at the same seam (the
 * lemma-promotion pattern). Direct `checkOnce()` still propagates.
 *
 * Ticks also never overlap (S87 audit): the raw interval let a check
 * slower than its interval run concurrently with itself, handing the
 * same violation snapshot to handlers from two in-flight checks at once.
 * `start()` now rides the `periodic` substrate (skip-if-in-flight + its
 * backstop catch); the site catch above keeps its message and fires
 * first. `checkOnce()` still propagates and may run beside a tick — it
 * is a direct caller, not the unattended path.
 */
import { ContractMonitor } from '@senars/loop/contract';
import { describe, expect, it } from 'vitest';

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

describe('contract monitor ticks (hermetic)', () => {
  it('tick survives a throwing registry check; checkOnce still propagates', async () => {
    const registry = {
      checkAll: async () => {
        throw new Error('checkAll boom');
      },
    } as never;
    const monitor = new ContractMonitor(registry);
    monitor.start({} as never, 10);
    try {
      await sleep(120); // several ticks throw; pre-fix each is an unhandled rejection
      await expect(monitor.checkOnce({} as never)).rejects.toThrow('checkAll boom');
    } finally {
      monitor.stop();
    }
  });

  it('a check slower than its interval never overlaps itself', async () => {
    let inFlight = 0;
    let maxInFlight = 0;
    let handled = 0;
    const registry = {
      checkAll: async () => {
        inFlight++;
        maxInFlight = Math.max(maxInFlight, inFlight);
        await sleep(60);
        inFlight--;
        return [{ passed: false, contractId: 'c1' }];
      },
    } as never;
    const monitor = new ContractMonitor(registry);
    monitor.addHandler(async () => {
      handled++;
    });
    monitor.start({} as never, 10);
    try {
      await sleep(220); // pre-fix: ~6 overlapping checks, duplicate handling
      expect(maxInFlight).toBe(1);
      expect(handled).toBeGreaterThanOrEqual(1); // ticks still fire and handle
    } finally {
      monitor.stop();
    }
  });
});
