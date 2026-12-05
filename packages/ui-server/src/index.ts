export {
  createHandlers,
  graphRoutes,
  healthRoutes,
  toolsRoutes,
  workspaceRoutes,
} from './handlers/index.js';
export { createProjection, projectionRoutes } from './projection/index.js';
export {
  type ClientMessage,
  ClientMessageSchema,
  createMessage,
  type ServerMessage,
  ServerMessageSchema,
} from './protocol/messages.js';
export {
  type GraphModel,
  GraphModelSchema,
  type ToolCall,
  ToolCallSchema,
  type Viewport,
  ViewportSchema,
  type WorkspaceState,
  WorkspaceStateSchema,
} from './protocol/schema.js';
export {
  broadcastToTopic,
  getClientCount,
  type Message,
  MessageSchema,
  websocket,
} from './protocol/websocket.js';
export { createScenarios, scenariosRoutes } from './scenarios/index.js';

import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { logger } from 'hono/logger';
import { createHandlers } from './handlers/index.js';
import { createProjection } from './projection/index.js';
import { websocket } from './protocol/websocket.js';
import { createScenarios } from './scenarios/index.js';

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

  const scenarios = createScenarios();
  app.route('/scenarios', scenarios);

  return app;
}

export async function startServer(config: ServerConfig) {
  const app = createApp(config);

  serve({
    fetch: app.fetch,
    port: config.port,
    hostname: config.host,
  });

  console.log(`Server running at http://${config.host}:${config.port}`);
}
