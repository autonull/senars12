/**
 * util.withTimeout disposal (S76 audit). The util's hand-rolled timeout race
 * kept no timer handle: every stage that settled before its deadline left
 * the losing timer armed — holding the event loop until it fired (the S31
 * hang-on-exit class) and rejecting into the void. The util `withTimeout`
 * disposes and unrefs that timer on every exit path; the cascade now
 * delegates to it. Fake-timer counts make the leaked timer observable
 * deterministically.
 */
import { withTimeout } from '@senars/util/async';
import { afterEach, describe, expect, it, vi } from 'vitest';

describe('util.withTimeout disposal (S76)', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('disposes the loser timer when the stage settles first', async () => {
    vi.useFakeTimers();
    const baseline = vi.getTimerCount();
    await expect(withTimeout(Promise.resolve(42), 60_000)).resolves.toBe(42);
    expect(
      vi.getTimerCount(),
      'loser timer must be disposed, not left holding the event loop'
    ).toBe(baseline);
  });

  it('rejects with the stage TIMEOUT error when the deadline wins', async () => {
    vi.useFakeTimers();
    const pending = withTimeout(new Promise<number>(() => {}), 1_000);
    const assertion = expect(pending).rejects.toMatchObject({ code: 'TIMEOUT' });
    await vi.advanceTimersByTimeAsync(1_000);
    await assertion;
  });
});
