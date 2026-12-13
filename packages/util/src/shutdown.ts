/**
 * Process lifecycle — the single signal → shutdown path for every SeNARS binary.
 * @public
 */

/** Default bound for one graceful shutdown before it is forced (incomplete). */
export const SHUTDOWN_TIMEOUT_MS = 30_000;

export function setupGracefulShutdown(
  shutdownFn: () => Promise<void>,
  logger?: { info: (msg: string) => void; error?: (msg: string, error?: unknown) => void },
  timeoutMs: number = SHUTDOWN_TIMEOUT_MS
): () => void {
  let shuttingDown = false;
  let forceExit: (() => void) | null = null;
  const handleShutdown = (signal: string) => {
    if (shuttingDown) {
      // Second signal during an in-flight shutdown: force it through the
      // first invocation's settle-once path. Re-entering the shutdown
      // function concurrently is how two unwinding paths race one agent
      // stop (S83 audit).
      if (forceExit) forceExit();
      else process.exit(1);
      return;
    }
    shuttingDown = true;
    logger?.info(`Received ${signal}, shutting down...`);

    // Settle exactly once, by whichever outcome wins: completion, failure,
    // the deadline, or a second signal. A failed shutdown is a failed exit
    // — log and exit nonzero instead of the old finally-exit(0) masking it
    // as success (S82 audit). A hung shutdown function is force-exited past
    // the deadline (incomplete) instead of holding the process past the
    // signal forever (S83 audit). The timer is deliberately ref'd: a hung
    // shutdown holding no handles would otherwise let the loop empty and
    // exit 0 before the deadline could report.
    let settled = false;
    const settle = (code: number, report: () => void): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      report();
      process.exit(code);
    };
    const fail = (message: string, error?: unknown): void =>
      settle(1, () => {
        if (logger?.error) logger.error(message, error);
        else logger?.info(error instanceof Error ? `${message}: ${error.message}` : message);
      });
    forceExit = () => fail(`Second signal (${signal}) during shutdown — forcing exit`);
    const timer =
      timeoutMs > 0
        ? setTimeout(() => fail(`Shutdown timed out after ${String(timeoutMs)}ms (${signal})`), timeoutMs)
        : undefined;
    // Deferred into the chain so a synchronously throwing shutdown function
    // settles as a failure instead of escaping the signal handler uncaught.
    void Promise.resolve()
      .then(() => shutdownFn())
      .then(
        () => settle(0, () => undefined),
        (error: unknown) => fail(`Shutdown failed after ${signal}`, error)
      );
  };
  const onInterrupt = (): void => handleShutdown('SIGINT');
  const onTerminate = (): void => handleShutdown('SIGTERM');

  process.on('SIGINT', onInterrupt);
  process.on('SIGTERM', onTerminate);

  return () => {
    process.off('SIGINT', onInterrupt);
    process.off('SIGTERM', onTerminate);
  };
}
