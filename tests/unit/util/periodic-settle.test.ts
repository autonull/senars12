/**
 * `periodic` ticks settle and never overlap (S85 audit). The substrate
 * armed a bare `setInterval(task)` and dropped whatever the task did: an
 * async task's rejection floated as an unhandled rejection (the LM health
 * probe, enrichment cycle, and ReasoningAboutReasoning analysis all hand
 * it `async` lambdas), a sync throw escaped the timer callback uncaught,
 * and a task slower than its interval overlapped itself concurrently.
 * Tasks are level-triggered state work at every call site (probe, drain,
 * flush, save, heartbeat, cycle), so the substrate now skips a tick while
 * the previous one is in flight and catches + logs failures at the seam;
 * call-site catches (where present) still fire first and log once.
 */
import { periodic, sleep } from '@senars/util/async';
import { describe, expect, it } from 'vitest';

describe('periodic settle (hermetic)', () => {
  it('an async rejecting task is caught + logged and ticks keep firing', async () => {
    let ticks = 0;
    const stop = periodic(async () => {
      ticks++;
      throw new Error('periodic async boom');
    }, 10);
    try {
      await sleep(80); // pre-fix: each tick an unhandled rejection
      expect(ticks).toBeGreaterThanOrEqual(3);
    } finally {
      stop();
    }
  });

  it('a sync throwing task is caught and ticks keep firing', async () => {
    let ticks = 0;
    const stop = periodic(() => {
      ticks++;
      throw new Error('periodic sync boom');
    }, 10);
    try {
      await sleep(80); // pre-fix: uncaught throw out of the timer callback
      expect(ticks).toBeGreaterThanOrEqual(3);
    } finally {
      stop();
    }
  });

  it('a task slower than its interval never overlaps itself', async () => {
    let inFlight = 0;
    let maxInFlight = 0;
    let runs = 0;
    const stop = periodic(async () => {
      runs++;
      inFlight++;
      maxInFlight = Math.max(maxInFlight, inFlight);
      await sleep(45);
      inFlight--;
    }, 10);
    try {
      await sleep(160);
      expect(maxInFlight).toBe(1);
      expect(runs).toBeGreaterThanOrEqual(2); // skipped ticks do not stall the loop
    } finally {
      stop();
    }
  });

  it('the disposer stops further ticks', async () => {
    let ticks = 0;
    const stop = periodic(() => {
      ticks++;
    }, 10);
    await sleep(35);
    stop();
    const settled = ticks;
    await sleep(40);
    expect(ticks).toBe(settled);
    expect(settled).toBeGreaterThanOrEqual(2);
  });
});
