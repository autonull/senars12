import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { z } from 'zod';

export const scenariosRoutes: Hono = new Hono();

scenariosRoutes.get('/', (c) => {
  return c.json({ scenarios: [] });
});

scenariosRoutes.post(
  '/',
  zValidator('json', z.object({ name: z.string(), config: z.unknown() })),
  (c) => {
    const { name, config } = c.req.valid('json');
    return c.json({ success: true, scenarioId: `scenario_${Date.now()}`, name, config });
  }
);

scenariosRoutes.get('/:id', (c) => {
  const id = c.req.param('id');
  return c.json({ scenario: { id, name: '', config: {} } });
});

scenariosRoutes.patch('/:id', zValidator('json', z.object({ config: z.unknown() })), (c) => {
  const id = c.req.param('id');
  const { config } = c.req.valid('json');
  return c.json({ success: true, scenarioId: id, config });
});

scenariosRoutes.post('/:id/run', (c) => {
  const id = c.req.param('id');
  return c.json({ success: true, runId: `run_${Date.now()}`, scenarioId: id, status: 'running' });
});

scenariosRoutes.get('/:id/runs', (c) => {
  const id = c.req.param('id');
  return c.json({ scenarioId: id, runs: [] });
});

export function createScenarios(): Hono {
  return scenariosRoutes;
}
