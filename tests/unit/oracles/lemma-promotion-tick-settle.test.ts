/**
 * Lemma-promotion ticks never overlap and never leak (TODO21 area C).
 * `start()` armed a raw `setInterval` whose promote pass could overlap
 * itself (slow pass vs interval) and whose second `start()` overwrote
 * the timer handle without clearing it — the leaked interval kept
 * promoting after `stop()`. The tick now rides the `periodic` substrate
 * (Batch 55 pattern: skip-if-in-flight, substrate backstop, site catch
 * keeps its message and fires first, double-start disposes the prior
 * timer). S88 adjudicated overlap latent-only (no async gap in
 * `createLemmaFromCandidate` today); this pins the insurance so a future
 * real await cannot reopen it. Direct `promote()` still propagates.
 */
import { LemmaPromotionManager, defaultLemmaPromotionConfig } from '@senars/oracles/lemma-promotion';
import { describe, expect, it, vi } from 'vitest';

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

const makeManager = (intervalMs: number): LemmaPromotionManager =>
  new LemmaPromotionManager({ ...defaultLemmaPromotionConfig, autoPromoteIntervalMs: intervalMs });

describe('lemma-promotion ticks (hermetic)', () => {
  it('a promote slower than its interval never overlaps itself', async () => {
    const manager = makeManager(10);
    let inFlight = 0;
    let maxInFlight = 0;
    vi.spyOn(manager, 'promote').mockImplementation(async () => {
      inFlight++;
      maxInFlight = Math.max(maxInFlight, inFlight);
      await sleep(60);
      inFlight--;
      return [];
    });
    manager.start();
    try {
      await sleep(220);
      expect(maxInFlight).toBe(1);
    } finally {
      manager.stop();
    }
  });

  it('double-start disposes the prior timer; stop() ends all ticks', async () => {
    const manager = makeManager(10);
    const spy = vi.spyOn(manager, 'promote').mockResolvedValue([]);
    manager.start();
    manager.start();
    try {
      await sleep(60);
      manager.stop();
      const callsAtStop = spy.mock.calls.length;
      await sleep(80);
      expect(spy.mock.calls.length).toBe(callsAtStop);
    } finally {
      manager.stop();
    }
  });

  it('ticks survive a throwing promote; direct promote() still propagates', async () => {
    const manager = makeManager(10);
    vi.spyOn(manager, 'promote').mockRejectedValue(new Error('promote boom'));
    manager.start();
    try {
      await sleep(120); // several ticks throw; site catch logs, substrate backstops
      manager.stop();
      await expect(manager.promote()).rejects.toThrow('promote boom');
    } finally {
      manager.stop();
    }
  });
});
