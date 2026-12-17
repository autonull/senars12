import { Hono } from 'hono';
import { z } from 'zod';
import type { CapabilityRoutes } from '../index';
import { createNAR, type NARConfig, type NARRuntime } from '@senars/nar';

const narConfigSchema = z.object({
  profile: z.enum(['device', 'desktop', 'server']).optional(),
  maxConcepts: z.number().optional(),
  maxCycles: z.number().optional()
});

const cycleSchema = z.object({
  input: z.string(),
  budget: z.number().optional()
});

let narRuntime: NARRuntime | null = null;

export function createNARRoutes(config?: NARConfig): CapabilityRoutes {
  return {
    mount(app: Hono) {
      const nar = new Hono();

      nar.post('/initialize', async (c) => {
        const cfg = narConfigSchema.parse(await c.req.json());
        narRuntime = await createNAR({ ...config, ...cfg });
        return c.json({ status: 'initialized', config: narRuntime.config });
      });

      nar.post('/cycle', async (c) => {
        if (!narRuntime) return c.json({ error: 'NAR not initialized' }, 400);
        const { input, budget } = cycleSchema.parse(await c.req.json());
        const result = await narRuntime.cycle(input, { budget });
        return c.json(result);
      });

      nar.get('/state', async (c) => {
        if (!narRuntime) return c.json({ error: 'NAR not initialized' }, 400);
        return c.json(narRuntime.getState());
      });

      nar.post('/concepts', async (c) => {
        if (!narRuntime) return c.json({ error: 'NAR not initialized' }, 400);
        const { query, limit } = z.object({ query: z.string(), limit: z.number().optional() }).parse(await c.req.json());
        const concepts = await narRuntime.queryConcepts(query, limit);
        return c.json(concepts);
      });

      nar.post('/beliefs', async (c) => {
        if (!narRuntime) return c.json({ error: 'NAR not initialized' }, 400);
        const { query, limit } = z.object({ query: z.string(), limit: z.number().optional() }).parse(await c.req.json());
        const beliefs = await narRuntime.queryBeliefs(query, limit);
        return c.json(beliefs);
      });

      nar.post('/skills', async (c) => {
        if (!narRuntime) return c.json({ error: 'NAR not initialized' }, 400);
        const { query, limit } = z.object({ query: z.string(), limit: z.number().optional() }).parse(await c.req.json());
        const skills = await narRuntime.querySkills(query, limit);
        return c.json(skills);
      });

      app.route('/v1/nar', nar);
    }
  };
}