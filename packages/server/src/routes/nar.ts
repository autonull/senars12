import { Hono } from 'hono';
import { z } from 'zod';
import type { CapabilityRoutes } from '../index';

const narConfigSchema = z.object({
  profile: z.enum(['device', 'desktop', 'server']).optional(),
  maxConcepts: z.number().optional(),
  maxCycles: z.number().optional()
});

const cycleSchema = z.object({
  input: z.string(),
  budget: z.number().optional()
});

interface NARRuntime {
  config: any;
  cycle(input: string, options?: { budget?: number }): Promise<any>;
  getState(): any;
  queryConcepts(query: string, limit?: number): Promise<any[]>;
  queryBeliefs(query: string, limit?: number): Promise<any[]>;
  querySkills(query: string, limit?: number): Promise<any[]>;
}

let narRuntime: NARRuntime | null = null;

export function createNARRoutes(config?: any): CapabilityRoutes {
  return {
    mount(app: Hono) {
      const nar = new Hono();

      nar.post('/initialize', async (c) => {
        const cfg = narConfigSchema.parse(await c.req.json());
        narRuntime = {
          config: { ...config, ...cfg },
          async cycle(input: string, options?: { budget?: number }) {
            return { input, cycles: 1, derivations: [], beliefs: [] };
          },
          getState() { return { concepts: 0, beliefs: 0, skills: 0 }; },
          async queryConcepts(query: string, limit?: number) { return []; },
          async queryBeliefs(query: string, limit?: number) { return []; },
          async querySkills(query: string, limit?: number) { return []; }
        };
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