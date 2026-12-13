/**
 * Process lifecycle — the single signal → shutdown path for every SeNARS binary.
 * @public
 */
export function setupGracefulShutdown(
  shutdownFn: () => Promise<void>,
  logger?: { info: (msg: string) => void; error?: (msg: string, error?: unknown) => void }
): () => void {
  const handleShutdown = (signal: string) => {
    logger?.info(`Received ${signal}, shutting down...`);
    // A failed shutdown is a failed exit: log and exit nonzero. The old
    // `.finally(() => process.exit(0))` masked every shutdown failure as
    // success to the supervisor (S82 audit).
    void shutdownFn().then(
      () => process.exit(0),
      (error: unknown) => {
        const detail = error instanceof Error ? error.message : String(error);
        if (logger?.error) logger.error(`Shutdown failed after ${signal}`, error);
        else logger?.info(`Shutdown failed after ${signal}: ${detail}`);
        process.exit(1);
      }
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
