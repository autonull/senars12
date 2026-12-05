import { Hono } from 'hono';

export const healthRoutes = new Hono();

healthRoutes.get('/', (c) => {
  return c.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    memory: process.memoryUsage(),
    version: process.version,
  });
});

healthRoutes.get('/ready', (c) => {
  return c.json({ ready: true });
});

healthRoutes.get('/live', (c) => {
  return c.json({ alive: true });
});
