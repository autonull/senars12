/**
 * FocusScheduler interval tick settles (S79 audit, Batch 45 class).
 * `start()` armed `periodic(() => void this.tick())` and dropped the
 * returned promise: a rejecting focus step escaped the deadline race as
 * a tick rejection and then as an unhandled rejection, crashing the host
 * process. Interval ticks now catch and log (the telemetry/lemma-promotion
 * pattern); direct `tick()`/`run()` calls still propagate — only the
 * unattended tick path swallows.
 */
import type { GameFocus as GameFocusType } from '@senars/focus';
import { createFocus, FocusBag, FocusScheduler } from '@senars/focus';
import { createGateRegistry } from '@senars/governance/gates/GateRegistry';
import { describe, expect, it } from 'vitest';

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

const rejectingFocus = (id: string): GameFocusType =>
  ({
    focus: createFocus({ gateRegistry: createGateRegistry(), id, weight: 1 }),
    step: async () => {
      throw new Error('focus step boom');
    },
  }) as unknown as GameFocusType;

describe('focus scheduler ticks (hermetic)', () => {
  it('interval tick survives a rejecting focus step; direct tick still propagates', async () => {
    const bag = new FocusBag({ capacity: 8 });
    const focus = rejectingFocus('boom');
    bag.add(focus.focus);
    const scheduler = new FocusScheduler({ bag, hz: 100, seed: 1 });
    scheduler.register(focus);
    scheduler.start();
    try {
      await sleep(120); // several ticks reject; pre-fix each is an unhandled rejection
      await expect(scheduler.tick()).rejects.toThrow('focus step boom');
    } finally {
      scheduler.stop();
    }
  });
});
