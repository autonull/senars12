import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { getMetricsAsJson, getMetricsAsText } from '@senars/metrics/prometheus';

/**
 * Metrics HTTP server for Prometheus scraping
 * Exposes /metrics endpoint with Prometheus format
 */

export interface MetricsServerOptions {
  port?: number;
  host?: string;
  path?: string;
}

let server: ReturnType<typeof createServer> | null = null;

/**
 * Start the metrics HTTP server
 */
export async function startMetricsServer(
  options: MetricsServerOptions = {}
): Promise<{ port: number; url: string }> {
  const port = options.port ?? 9090;
  const host = options.host ?? '0.0.0.0';
  const path = options.path ?? '/metrics';

  return new Promise((resolve, reject) => {
    server = createServer(async (req: IncomingMessage, res: ServerResponse) => {
      // CORS headers for Prometheus
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

      if (req.method === 'OPTIONS') {
        res.writeHead(204);
        res.end();
        return;
      }

      if (req.url === path || req.url === `${path}/`) {
        try {
          const accept = req.headers.accept || '';
          if (accept.includes('application/json')) {
            const metrics = await getMetricsAsJson();
            res.setHeader('Content-Type', 'application/json');
            res.writeHead(200);
            res.end(JSON.stringify(metrics));
          } else {
            const metrics = await getMetricsAsText();
            res.setHeader('Content-Type', 'text/plain; version=0.0.4; charset=utf-8');
            res.writeHead(200);
            res.end(metrics);
          }
        } catch (error) {
          console.error('Metrics endpoint error:', error);
          res.writeHead(500);
          res.end('Internal Server Error');
        }
        return;
      }

      if (req.url === '/health' || req.url === '/health/') {
        res.setHeader('Content-Type', 'application/json');
        res.writeHead(200);
        res.end(JSON.stringify({ status: 'ok', timestamp: Date.now() }));
        return;
      }

      res.writeHead(404);
      res.end('Not Found');
    });

    server.on('error', (error) => {
      reject(error);
    });

    server.listen(port, host, () => {
      const url = `http://${host}:${port}${path}`;
      console.log(`[Metrics] Server listening on ${url}`);
      resolve({ port, url });
    });
  });
}

/**
 * Stop the metrics HTTP server
 */
export async function stopMetricsServer(): Promise<void> {
  if (server) {
    return new Promise((resolve) => {
      server!.close(() => {
        server = null;
        console.log('[Metrics] Server stopped');
        resolve();
      });
    });
  }
}

/**
 * Get the running server instance (for testing)
 */
export function getMetricsServer(): ReturnType<typeof createServer> | null {
  return server;
}
