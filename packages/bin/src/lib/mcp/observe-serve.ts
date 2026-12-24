/**
 * Observe bundle HTTP serving — shared by the replay MCP tool.
 */

import type { Server } from 'node:http';
import { createLogger } from '@senars/util/logger';

const logger = createLogger({ scope: 'bin:mcp:tools' });

/**
 * Answer a failed bundle-serve request instead of floating the rejection:
 * an async `createServer` handler's throw escapes the HTTP server entirely
 * (unhandled rejection + a response that never ends) (S81 audit).
 */
const failServeRequest = (res: import('node:http').ServerResponse, error: unknown): void => {
  logger.error('bundle serve handler failed', error instanceof Error ? error : undefined);
  if (res.headersSent) {
    res.end();
    return;
  }
  res.writeHead(500).end('Internal Server Error');
};

/** Serve a recorded observe bundle directory over HTTP (the `observe_replay` serve mode). */
export const serveBundleDirectory = async (bundleDir: string, port: number): Promise<Server> => {
  const { createServer } = await import('node:http');
  const { createReadStream, statSync } = await import('node:fs');
  const { join, extname } = await import('node:path');

  const mimeTypes: Record<string, string> = {
    '.webm': 'video/webm',
    '.cast': 'application/octet-stream',
    '.json': 'application/json',
    '.md': 'text/markdown',
    '.jpg': 'image/jpeg',
    '.jsonl': 'application/json',
  };

  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? '/', `http://localhost:${port}`);
      let filePath = join(bundleDir, url.pathname.slice(1));
      if (!filePath.startsWith(bundleDir)) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }
      try {
        const stat = statSync(filePath);
        if (stat.isDirectory()) filePath = join(filePath, 'index.html');
      } catch {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = extname(filePath);
      const contentType = mimeTypes[ext] || 'application/octet-stream';
      const stream = createReadStream(filePath);
      let opened = false;
      stream.once('error', (error) => {
        if (opened) {
          logger.error('bundle serve stream failed', error);
          res.destroy(error);
          return;
        }
        failServeRequest(res, error);
      });
      stream.once('open', () => {
        opened = true;
        res.writeHead(200, { 'Content-Type': contentType });
        stream.pipe(res);
      });
    } catch (error) {
      failServeRequest(res, error);
    }
  });

  await new Promise<void>((resolve, reject) => {
    const onError = (error: Error): void => reject(error);
    server.once('error', onError);
    server.listen(port, () => {
      server.off('error', onError);
      resolve();
    });
  });
  server.on('error', (error) =>
    logger.error('bundle serve server error', error instanceof Error ? error : undefined)
  );
  return server;
};
