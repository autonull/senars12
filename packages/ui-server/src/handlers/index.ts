export { graphRoutes } from './graph.js';
export { healthRoutes } from './health.js';
export { toolsRoutes } from './tools.js';
export { workspaceRoutes } from './workspace.js';

import { Hono } from 'hono';
import { graphRoutes } from './graph.js';
import { healthRoutes } from './health.js';
import { toolsRoutes } from './tools.js';
import { workspaceRoutes } from './workspace.js';

export function createHandlers() {
  const app = new Hono();

  app.route('/graph', graphRoutes);
  app.route('/workspace', workspaceRoutes);
  app.route('/tools', toolsRoutes);
  app.route('/health', healthRoutes);

  return app;
}
