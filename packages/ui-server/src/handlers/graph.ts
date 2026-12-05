import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { z } from 'zod';
import { GraphModelSchema } from '../protocol/schema.js';

export const graphRoutes = new Hono();

const UpdateGraphSchema = z.object({
  model: GraphModelSchema,
});

graphRoutes.get('/model', (c) => {
  return c.json({ model: null });
});

graphRoutes.post('/model', zValidator('json', UpdateGraphSchema), (c) => {
  const { model } = c.req.valid('json');
  return c.json({ success: true, model });
});

graphRoutes.get('/viewport', (c) => {
  return c.json({ x: 0, y: 0, zoom: 1 });
});

graphRoutes.post(
  '/viewport',
  zValidator('json', z.object({ x: z.number(), y: z.number(), zoom: z.number() })),
  (c) => {
    const viewport = c.req.valid('json');
    return c.json({ success: true, viewport });
  }
);

graphRoutes.post(
  '/layout',
  zValidator(
    'json',
    z.object({ algorithm: z.string(), options: z.record(z.string(), z.unknown()).optional() })
  ),
  (c) => {
    const { algorithm } = c.req.valid('json');
    return c.json({ success: true, algorithm });
  }
);
