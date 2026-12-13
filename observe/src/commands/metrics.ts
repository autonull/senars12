import { startMetricsServer, stopMetricsServer } from '@senars/metrics';
import type { Flags } from '@senars/util/cli';
import { fail } from './helpers.js';
import { observeCommandMeta } from './meta.js';
// Import observe metrics to register them with the shared Prometheus registry
import '@senars/observe/metrics';

let isRunning = false;

/**
 * Run `stop` for a signal-terminated metrics server, then exit. A failed
 * stop logs and exits 1 (the graceful-shutdown semantics) instead of
 * floating the rejection and never exiting past the signal (S84 audit).
 */
export const stopOnSignal = async (stop: () => Promise<void>): Promise<void> => {
  try {
    await stop();
  } catch (error) {
    console.error(
      `Metrics server stop failed: ${error instanceof Error ? error.message : String(error)}`
    );
    process.exit(1);
    return;
  }
  isRunning = false;
  process.exit(0);
};

async function cmdMetrics(flags: Flags): Promise<number> {
  const subcommand = flags.positional[0] || 'start';

  switch (subcommand) {
    case 'start': {
      if (isRunning) {
        console.log('Metrics server already running');
        return 0;
      }

      const port = flags.num('--port', 9090);
      const host = flags.str('--host', '0.0.0.0');
      const path = flags.str('--path', '/metrics');

      try {
        const { url } = await startMetricsServer({ port, host, path });
        isRunning = true;
        console.log(`Metrics server started at ${url}`);
        console.log('Press Ctrl+C to stop');

        // Handle graceful shutdown (`once`: a second signal cannot re-enter
        // the stop; with no listener left it takes the default exit).
        process.once('SIGINT', () => void stopOnSignal(stopMetricsServer));
        process.once('SIGTERM', () => void stopOnSignal(stopMetricsServer));

        // Keep process alive
        await new Promise(() => {});
        return 0;
      } catch (error) {
        return fail(
          `Failed to start metrics server: ${error instanceof Error ? error.message : String(error)}`
        );
      }
    }

    case 'stop': {
      if (!isRunning) {
        console.log('Metrics server not running');
        return 0;
      }
      await stopMetricsServer();
      isRunning = false;
      console.log('Metrics server stopped');
      return 0;
    }

    case 'status': {
      console.log(`Metrics server: ${isRunning ? 'running' : 'stopped'}`);
      return 0;
    }

    default: {
      return fail(`Unknown subcommand: ${subcommand}. Use start|stop|status`);
    }
  }
}

export const metricsCommand = {
  ...observeCommandMeta('metrics'),
  execute: cmdMetrics,
};
