/**
 * ContractMonitor interval tick settles (S77 audit). `start()` armed
 * `setInterval(async () => { await this.checkAndHandle(...) })` with no
 * catch: a throwing registry check escaped as an unhandled rejection and
 * crashed the host process. Violation handlers were already individually
 * guarded; the tick now catches and logs at the same seam (the
 * lemma-promotion pattern). Direct `checkOnce()` still propagates.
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
});
