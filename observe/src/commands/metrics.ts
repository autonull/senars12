import type { Flags } from '@senars/util/cli';
import { startMetricsServer, stopMetricsServer } from '@senars/metrics/server';
import { fail } from './helpers.js';
// Import observe metrics to register them with the shared Prometheus registry
import '@senars/observe/metrics';

let isRunning = false;

export async function cmdMetrics(flags: Flags): Promise<number> {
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
        
        // Handle graceful shutdown
        process.on('SIGINT', async () => {
          await stopMetricsServer();
          isRunning = false;
          process.exit(0);
        });
        process.on('SIGTERM', async () => {
          await stopMetricsServer();
          isRunning = false;
          process.exit(0);
        });
        
        // Keep process alive
        await new Promise(() => {});
        return 0;
      } catch (error) {
        return fail(`Failed to start metrics server: ${error instanceof Error ? error.message : String(error)}`);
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
  name: 'metrics',
  description: 'Manage Prometheus metrics HTTP server',
  usage: 'senars observe metrics <start|stop|status> [--port <port>] [--host <host>] [--path <path>]',
  execute: cmdMetrics,
};