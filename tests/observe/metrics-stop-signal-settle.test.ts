/**
 * Metrics command signal stop settles (S84 audit, Batch 51 recorded entry).
 * The SIGINT/SIGTERM handlers awaited `stopMetricsServer()` then exited:
 * a rejecting stop floated as an unhandled rejection and `process.exit`
 * was never reached, hanging the process past the signal. A stop failure
 * now logs and exits 1 (the Batch 50/51 shutdown semantics); success
 * still exits 0. Handlers are `once` at the registration site so a second
 * signal cannot re-enter the stop.
 */
import { stopOnSignal } from '@senars/observe/commands/metrics';
import { afterEach, describe, expect, it, vi } from 'vitest';

describe('metrics stop-on-signal (hermetic)', () => {
  const exitSpy = vi.spyOn(process, 'exit').mockImplementation((() => undefined) as never);

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('exits 0 after a clean stop', async () => {
    await stopOnSignal(async () => undefined);
    expect(exitSpy).toHaveBeenCalledWith(0);
  });

  it('a rejecting stop still exits — 1, not a float + hang', async () => {
    await stopOnSignal(async () => {
      throw new Error('metrics stop boom');
    }).catch(() => undefined); // pre-fix the helper rejects and never exits
    expect(exitSpy).toHaveBeenCalledWith(1);
    expect(exitSpy).not.toHaveBeenCalledWith(0);
  });
});
