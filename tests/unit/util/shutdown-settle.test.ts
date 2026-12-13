/**
 * Graceful-shutdown failures settle with a failure exit (S82 audit).
 * `setupGracefulShutdown` exited in a `.finally(() => process.exit(0))`:
 * a rejecting shutdown function (agent stop failure, unwinding error)
 * still exited 0, reporting success to the supervisor, and the rejection
 * vanished into the finally. Failure now logs (when the logger can) and
 * exits 1; success still exits 0.
 *
 * A never-settling shutdown function is bounded too (S83 audit): past
 * `timeoutMs` it logs and exits 1 (forced, incomplete) instead of
 * hanging the process past the signal forever, and a second signal
 * during an in-flight shutdown force-exits 1 at once instead of
 * re-entering the shutdown function concurrently. Whichever outcome
 * wins settles exactly once.
 */
import { setupGracefulShutdown } from '@senars/util/shutdown';
import { afterEach, describe, expect, it, vi } from 'vitest';

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

describe('graceful shutdown settle (hermetic)', () => {
  const exitSpy = vi.spyOn(process, 'exit').mockImplementation((() => undefined) as never);
  const logger = { info: vi.fn(), error: vi.fn() };

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('exits 1 and logs when the shutdown function rejects', async () => {
    const unregister = setupGracefulShutdown(async () => {
      throw new Error('agent stop boom');
    }, logger);
    try {
      process.emit('SIGINT');
      await sleep(30);
      expect(logger.error).toHaveBeenCalled();
      expect(exitSpy).toHaveBeenCalledWith(1);
      expect(exitSpy).not.toHaveBeenCalledWith(0);
    } finally {
      unregister();
    }
  });

  it('exits 0 without error logging when shutdown succeeds', async () => {
    const unregister = setupGracefulShutdown(async () => undefined, logger);
    try {
      process.emit('SIGTERM');
      await sleep(30);
      expect(exitSpy).toHaveBeenCalledWith(0);
      expect(logger.error).not.toHaveBeenCalled();
    } finally {
      unregister();
    }
  });

  it('a hung shutdown function is force-exited past the deadline', async () => {
    const unregister = setupGracefulShutdown(
      () => new Promise<void>(() => undefined), // never settles
      logger,
      30
    );
    try {
      process.emit('SIGINT');
      await sleep(120);
      expect(exitSpy).toHaveBeenCalledTimes(1);
      expect(exitSpy).toHaveBeenCalledWith(1);
      expect(logger.error).toHaveBeenCalled();
    } finally {
      unregister();
    }
  });

  it('a synchronously throwing shutdown function settles as failure exit 1', async () => {
    const unregister = setupGracefulShutdown((() => {
      throw new Error('sync stop boom');
    }) as never, logger);
    try {
      expect(() => process.emit('SIGINT')).not.toThrow();
      await sleep(30);
      expect(exitSpy).toHaveBeenCalledWith(1);
    } finally {
      unregister();
    }
  });

  it('a second signal during shutdown force-exits once instead of re-entering', async () => {
    let runs = 0;
    const unregister = setupGracefulShutdown(async () => {
      runs++;
      await sleep(80);
    }, logger);
    try {
      process.emit('SIGINT');
      await sleep(10);
      process.emit('SIGTERM'); // second signal: force, do not re-enter
      await sleep(150);
      expect(runs).toBe(1);
      expect(exitSpy).toHaveBeenCalledTimes(1);
      expect(exitSpy).toHaveBeenCalledWith(1);
    } finally {
      unregister();
    }
  });
});
