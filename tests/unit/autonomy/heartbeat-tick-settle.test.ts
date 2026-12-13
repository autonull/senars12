/**
 * Autonomy heartbeat interval tick settles (S79 audit, Batch 45 class).
 * `start()` armed `periodic(() => void this.tick())` and dropped the
 * returned promise: a rejecting tick (`ports.step()` / `admitQuestion()`
 * failure) escaped as an unhandled rejection and crashed the host
 * process. Interval ticks now catch and log (the telemetry/lemma-promotion
 * pattern); direct `tick()` calls still propagate — only the unattended
 * tick path swallows.
 */
import { AutonomyHeartbeat, resolveAutonomyConfig } from '@senars/autonomy';
import type { AutonomyPorts } from '@senars/autonomy';
import { describe, expect, it } from 'vitest';

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

const rejectingPorts = (): AutonomyPorts => ({
  cycle: () => 0,
  now: () => Date.now(),
  step: async () => {
    throw new Error('step boom');
  },
  pressure: () => 0,
  conceptCount: () => 0,
  observations: () => [],
  admitQuestion: async () => undefined,
  checkpoint: () => undefined,
  consolidate: () => undefined,
  evictionReport: () => undefined,
  emit: () => undefined,
});

describe('autonomy heartbeat ticks (hermetic)', () => {
  it('interval tick survives a rejecting step; direct tick still propagates', async () => {
    const heartbeat = new AutonomyHeartbeat(
      resolveAutonomyConfig({ enabled: true, mode: 'continuous', hz: 100 }),
      rejectingPorts()
    );
    heartbeat.start();
    try {
      await sleep(120); // several ticks reject; pre-fix each is an unhandled rejection
      await expect(heartbeat.tick()).rejects.toThrow('step boom');
    } finally {
      heartbeat.stop();
    }
  });
});
