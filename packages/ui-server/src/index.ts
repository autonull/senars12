export * from './protocol';
export * from './handlers';
export * from './projection';
export * from './scenarios';

import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { logger } from 'hono/logger';
import { websocket } from './protocol/websocket';
import { createHandlers } from './handlers';
import { createProjection } from './projection';

export interface ServerConfig {
  port: number;
  host: string;
  corsOrigins: string[];
  enableWebSocket: boolean;
}

export function createApp(config: Partial<ServerConfig> = {}) {
  const app = new Hono();

  app.use('*', cors({ origin: config.corsOrigins || ['*'], credentials: true }));
  app.use('*', logger());

  if (config.enableWebSocket !== false) {
    app.route('/ws', websocket);
  }

  const handlers = createHandlers();
  app.route('/api', handlers);

  const projection = createProjection();
  app.route('/projection', projection);

  return app;
}

export async function startServer(config: ServerConfig) {
  const app = createApp(config);

  const server = Bun.serve({
    port: config.port,
    hostname: config.host,
    fetch: app.fetch,
    websocket: config.enableWebSocket !== false ? websocket.upgrade : undefined,
  });

  console.log(`Server running at http://${config.host}:${config.port}`);
  return server;
}

export { createHandlers } from './handlers';
export { createProjection } from './projection';
export { websocket } from './protocol/websocket';