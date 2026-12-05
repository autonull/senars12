export * from './graph';
export * from './workspace';
export * from './tools';
export * from './health';

import { Hono } from 'hono';
import { z } from 'zod';
import { graphRoutes } from './graph';
import { workspaceRoutes } from './workspace';
import { toolsRoutes } from './tools';
import { healthRoutes } from './health';

export function createHandlers() {
  const app = new Hono();

  app.route('/graph', graphRoutes);
  app.route('/workspace', workspaceRoutes);
  app.route('/tools', toolsRoutes);
  app.route('/health', healthRoutes);

  return app;
}