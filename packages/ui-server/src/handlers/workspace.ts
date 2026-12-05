import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { z } from 'zod';
import { WorkspaceStateSchema } from '../protocol/schema.js';

export const workspaceRoutes = new Hono();

workspaceRoutes.get('/state', (c) => {
  return c.json({ state: {} });
});

workspaceRoutes.post('/state', zValidator('json', WorkspaceStateSchema), (c) => {
  const state = c.req.valid('json');
  return c.json({ success: true, state });
});

workspaceRoutes.get('/panels', (c) => {
  return c.json({ panels: [] });
});

workspaceRoutes.post(
  '/panels',
  zValidator('json', z.object({ panelId: z.string(), open: z.boolean() })),
  (c) => {
    const { panelId, open } = c.req.valid('json');
    return c.json({ success: true, panelId, open });
  }
);

workspaceRoutes.get('/history', (c) => {
  return c.json({ history: [] });
});

workspaceRoutes.post(
  '/history',
  zValidator('json', z.object({ action: z.string(), data: z.unknown() })),
  (c) => {
    const { action, data } = c.req.valid('json');
    return c.json({ success: true, action, data });
  }
);
