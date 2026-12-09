/**
 * Effect executor lifecycle (TODO16 §1.3/P5): queued→claimed→running→
 * done|failed, height leases, retryable-only retries bounded by
 * `maxEffectAttempts`, dead-letter on exhaustion — deterministic log.
 */
import { EffectExecutor, type EffectEvent } from '@senars/kernel';
import { describe, expect, it } from 'vitest';

const retryable = (error: unknown): boolean =>
  error instanceof Error && error.message.includes('retryable');

const make = (handlers: ConstructorParameters<typeof EffectExecutor>[0]['handlers']) =>
  new EffectExecutor({ maxAttempts: 3, leaseHeight: 5, isRetryable: retryable, handlers });

const types = (events: readonly EffectEvent[]): string[] => events.map((e) => e.type);

describe('EffectExecutor lifecycle', () => {
  it('performs a queued effect: queued→claimed→running→done', async () => {
    const exec = make({
      fetch: async (effect) => ({ effectId: effect.id, ok: true, detail: 'fetched' }),
    });
    exec.enqueue([{ id: 'e1', kind: 'fetch' }]);
    const outcomes = await exec.drain('worker');

    expect(outcomes).toEqual([{ effectId: 'e1', ok: true, detail: 'fetched' }]);
    expect(types(exec.log)).toEqual([
      'effect.queued',
      'effect.claimed',
      'effect.running',
      'effect.done',
    ]);
    expect(exec.get('e1')?.state).toBe('done');
  });

  it('retries retryable failures up to maxEffectAttempts, then succeeds', async () => {
    let calls = 0;
    const exec = make({
      flaky: async (effect) => {
        calls++;
        if (calls < 3) throw new Error('retryable boom');
        return { effectId: effect.id, ok: true };
      },
    });
    const outcome = await exec.execute({ id: 'e1', kind: 'flaky' });

    expect(outcome.ok).toBe(true);
    expect(calls).toBe(3);
    expect(types(exec.log)).toContain('effect.failed');
    expect(exec.get('e1')?.state).toBe('done');
  });

  it('dead-letters after exhausting retryable attempts', async () => {
    let calls = 0;
    const exec = make({
      always: async () => {
        calls++;
        throw new Error('retryable always');
      },
    });
    const outcome = await exec.execute({ id: 'e1', kind: 'always' });

    expect(outcome).toEqual({
      effectId: 'e1',
      ok: false,
      detail: 'retryable always',
    });
    expect(calls).toBe(3);
    expect(exec.get('e1')?.state).toBe('dead');
    expect(types(exec.log).at(-1)).toBe('effect.dead-letter');
  });

  it('dead-letters non-retryable failures on the first attempt', async () => {
    let calls = 0;
    const exec = make({
      fatal: async () => {
        calls++;
        throw new Error('fatal config');
      },
    });
    const outcome = await exec.execute({ id: 'e1', kind: 'fatal' });

    expect(outcome.ok).toBe(false);
    expect(calls).toBe(1);
    expect(exec.get('e1')?.state).toBe('dead');
  });

  it('dead-letters unknown effect kinds without a handler', async () => {
    const exec = make({});
    const outcome = await exec.execute({ id: 'e1', kind: 'mystery' });

    expect(outcome.ok).toBe(false);
    expect(outcome.detail).toContain('unknown effect kind');
    expect(exec.get('e1')?.state).toBe('dead');
  });

  it('reclaims effects whose height lease expired (crash-mid-effect)', async () => {
    const exec = make({ fetch: async (e) => ({ effectId: e.id, ok: true }) });
    exec.enqueue([
      { id: 'stuck', kind: 'fetch' },
      { id: 'a', kind: 'fetch' },
      { id: 'b', kind: 'fetch' },
      { id: 'c', kind: 'fetch' },
      { id: 'd', kind: 'fetch' },
    ]);
    // Worker claims 'stuck' then dies (never runs it). Lease: claim seq + 5.
    expect(exec.claim('stuck', 'dead-worker')?.state).toBe('claimed');
    expect(exec.expireLeases()).toEqual([]);

    // Advance instance height past the lease with other work.
    for (const id of ['a', 'b']) {
      expect((await exec.execute({ id, kind: 'fetch' })).ok).toBe(true);
    }
    expect(exec.expireLeases()).toEqual(['stuck']);
    expect(exec.get('stuck')?.state).toBe('queued');

    // Reclaimed effect is performable by the next drain.
    const outcomes = await exec.drain('rescuer');
    expect(outcomes.map((o) => o.effectId)).toContain('stuck');
  });

  it('produces a byte-identical event log for identical inputs (replay)', async () => {
    const run = async (): Promise<string> => {
      const exec = make({
        fetch: async (e) => ({ effectId: e.id, ok: true }),
        flaky: async () => {
          throw new Error('retryable x');
        },
      });
      exec.enqueue([
        { id: 'e1', kind: 'fetch' },
        { id: 'e2', kind: 'flaky' },
      ]);
      await exec.drain();
      return JSON.stringify(exec.log);
    };
    expect(await run()).toBe(await run());
  });
});
