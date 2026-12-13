/**
 * Edge worker stop-signal wait settles (S84 audit, Batch 51 recorded entry).
 * `runEdgeWorker` kept the process alive on a bare async signal handler:
 * `await shutdownWebUI()` then resolve — a rejecting web-UI close floated
 * as an unhandled rejection and the keep-alive promise never resolved, so
 * the process hung past SIGINT; a second signal re-ran the close
 * concurrently. The wait now settles exactly once: failures are logged,
 * listeners come off, and resolution happens in `finally`.
 */
import { waitForStopSignal } from '@senars/bin/commands/edge/run';
import { describe, expect, it } from 'vitest';

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
const HUNG = Symbol('hung');

const settleOutcome = async (promise: Promise<void>): Promise<symbol | 'resolved'> =>
  Promise.race([promise.then(() => 'resolved' as const), sleep(250).then(() => HUNG)]);

describe('edge stop-signal wait (hermetic)', () => {
  it('resolves after a clean shutdown on SIGINT', async () => {
    let ran = false;
    const waiting = waitForStopSignal(async () => {
      ran = true;
    });
    process.emit('SIGINT');
    expect(await settleOutcome(waiting)).toBe('resolved');
    expect(ran).toBe(true);
  });

  it('a rejecting shutdown still resolves (no float, no hang past the signal)', async () => {
    const waiting = waitForStopSignal(async () => {
      throw new Error('webui close boom');
    });
    process.emit('SIGINT');
    expect(await settleOutcome(waiting)).toBe('resolved');
  });

  it('a second signal during shutdown does not re-enter the shutdown', async () => {
    let runs = 0;
    const waiting = waitForStopSignal(async () => {
      runs++;
      await sleep(50);
    });
    process.emit('SIGINT');
    await sleep(10);
    process.emit('SIGTERM');
    expect(await settleOutcome(waiting)).toBe('resolved');
    expect(runs).toBe(1);
  });
});
