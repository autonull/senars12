/**
 * DisposalRegistry late registrations settle (S82 audit). `add()` after
 * disposal ran the teardown as `void teardown()`: an async rejection
 * floated as an unhandled rejection and a sync throw escaped `add()`
 * into whatever subscribe path raced shutdown. Late teardowns now run
 * (immediately, sync stays sync) with failures caught + logged. The
 * normal `disposeAll()` contract is unchanged: the first failure still
 * surfaces to the caller — only the unattended late path swallows.
 */
import { DisposalRegistry } from '@senars/util/disposal';
import { describe, expect, it } from 'vitest';

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

describe('disposal registry late-add settle (hermetic)', () => {
  it('runs a late async teardown and survives its rejection', async () => {
    const registry = new DisposalRegistry();
    await registry.disposeAll();
    let ran = false;
    registry.add(async () => {
      ran = true;
      throw new Error('late async boom');
    });
    await sleep(50); // pre-fix: unhandled rejection
    expect(ran).toBe(true);
  });

  it('runs a late sync teardown and survives its throw', () => {
    const registry = new DisposalRegistry();
    void registry.disposeAll();
    let ran = false;
    expect(() =>
      registry.add(() => {
        ran = true;
        throw new Error('late sync boom');
      })
    ).not.toThrow();
    expect(ran).toBe(true); // sync teardown still ran synchronously in add()
  });

  it('disposeAll still surfaces the first failure to its caller', async () => {
    const registry = new DisposalRegistry();
    registry.add(async () => {
      throw new Error('disposeAll boom');
    });
    await expect(registry.disposeAll()).rejects.toThrow('disposeAll boom');
  });
});
