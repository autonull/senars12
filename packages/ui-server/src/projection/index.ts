import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { z } from 'zod';

export const projectionRoutes = new Hono();

projectionRoutes.get('/views', (c) => {
  return c.json({ views: [] });
});

projectionRoutes.post(
  '/views',
  zValidator('json', z.object({ name: z.string(), spec: z.unknown() })),
  (c) => {
    const { name, spec } = c.req.valid('json');
    return c.json({ success: true, viewId: `view_${Date.now()}`, name, spec });
  }
);

projectionRoutes.get('/views/:id', (c) => {
  const id = c.req.param('id');
  return c.json({ view: { id, name: '', spec: {} } });
});

projectionRoutes.patch('/views/:id', zValidator('json', z.object({ spec: z.unknown() })), (c) => {
  const id = c.req.param('id');
  const { spec } = c.req.valid('json');
  return c.json({ success: true, viewId: id, spec });
});

projectionRoutes.delete('/views/:id', (c) => {
  const id = c.req.param('id');
  return c.json({ success: true, viewId: id });
});

export function createProjection() {
  return projectionRoutes;
}
