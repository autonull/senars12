/**
 * JudgmentCascade stage timeout disposal (S76 audit). The cascade's
 * hand-rolled timeout race kept no timer handle: every stage that settled
 * before its deadline (the normal case, `stageTimeoutMs` default 5000)
 * left the losing timer armed — holding the event loop until it fired
 * (the S31 hang-on-exit class) and rejecting into the void. The util
 * `withTimeout` disposes and unrefs that timer on every exit path; the
 * cascade now delegates to it. Fake-timer counts make the leaked timer
 * observable deterministically.
 */
import { JudgmentCascade } from '@senars/faculties/judgment/cascade';
import { afterEach, describe, expect, it, vi } from 'vitest';

type TimeoutRace = { withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> };

const cascade = (): TimeoutRace => new JudgmentCascade() as unknown as TimeoutRace;

describe('judgment cascade stage timeout (hermetic)', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('disposes the loser timer when the stage settles first', async () => {
    const race = cascade();
    vi.useFakeTimers();
    const baseline = vi.getTimerCount();
    await expect(race.withTimeout(Promise.resolve(42), 60_000)).resolves.toBe(42);
    expect(
      vi.getTimerCount(),
      'loser timer must be disposed, not left holding the event loop'
    ).toBe(baseline);
  });

  it('rejects with the stage TIMEOUT error when the deadline wins', async () => {
    const race = cascade();
    vi.useFakeTimers();
    const pending = race.withTimeout(new Promise<number>(() => {}), 1_000);
    const assertion = expect(pending).rejects.toMatchObject({ code: 'TIMEOUT' });
    await vi.advanceTimersByTimeAsync(1_000);
    await assertion;
  });
});
