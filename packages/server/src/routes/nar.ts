import { Hono } from 'hono';
import { z } from 'zod';
import type { CapabilityRoutes, HealthStatus } from '../index';
import { getTenantIsolation } from '../tenant/isolation';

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

const narRuntimes = new Map<string, NARRuntime>();

function getNARRuntime(tenantId: string): NARRuntime | null {
  return narRuntimes.get(tenantId) ?? null;
}

function setNARRuntime(tenantId: string, runtime: NARRuntime): void {
  narRuntimes.set(tenantId, runtime);
}

export function createNARRoutes(config?: any): CapabilityRoutes {
  return {
    async healthCheck(): Promise<HealthStatus> {
      return {
        healthy: true,
        name: 'nar',
        message: 'Capability operational',
        timestamp: Date.now(),
      };
    },

    mount(app: Hono) {
      const nar = new Hono();

      nar.post('/initialize', async (c) => {
        const isolation = getTenantIsolation(c);
        const cfg = narConfigSchema.parse(await c.req.json());
        const runtime: NARRuntime = {
          config: { ...config, ...cfg },
          async cycle(input: string, options?: { budget?: number }) {
            return { input, cycles: 1, derivations: [], beliefs: [] };
          },
          getState() { return { concepts: 0, beliefs: 0, skills: 0 }; },
          async queryConcepts(query: string, limit?: number) { return []; },
          async queryBeliefs(query: string, limit?: number) { return []; },
          async querySkills(query: string, limit?: number) { return []; }
        };
        setNARRuntime(isolation.tenantId, runtime);
        return c.json({ status: 'initialized', config: runtime.config, tenantId: isolation.tenantId });
      });

      nar.post('/cycle', async (c) => {
        const isolation = getTenantIsolation(c);
        const runtime = getNARRuntime(isolation.tenantId);
        if (!runtime) return c.json({ error: 'NAR not initialized' }, 400);
        const { input, budget } = cycleSchema.parse(await c.req.json());
        const result = await runtime.cycle(input, { budget });
        return c.json(result);
      });

      nar.get('/state', async (c) => {
        const isolation = getTenantIsolation(c);
        const runtime = getNARRuntime(isolation.tenantId);
        if (!runtime) return c.json({ error: 'NAR not initialized' }, 400);
        return c.json({ ...runtime.getState(), tenantId: isolation.tenantId });
      });

      nar.post('/concepts', async (c) => {
        const isolation = getTenantIsolation(c);
        const runtime = getNARRuntime(isolation.tenantId);
        if (!runtime) return c.json({ error: 'NAR not initialized' }, 400);
        const { query, limit } = z.object({ query: z.string(), limit: z.number().optional() }).parse(await c.req.json());
        const concepts = await runtime.queryConcepts(query, limit);
        return c.json(concepts);
      });

      nar.post('/beliefs', async (c) => {
        const isolation = getTenantIsolation(c);
        const runtime = getNARRuntime(isolation.tenantId);
        if (!runtime) return c.json({ error: 'NAR not initialized' }, 400);
        const { query, limit } = z.object({ query: z.string(), limit: z.number().optional() }).parse(await c.req.json());
        const beliefs = await runtime.queryBeliefs(query, limit);
        return c.json(beliefs);
      });

      nar.post('/skills', async (c) => {
        const isolation = getTenantIsolation(c);
        const runtime = getNARRuntime(isolation.tenantId);
        if (!runtime) return c.json({ error: 'NAR not initialized' }, 400);
        const { query, limit } = z.object({ query: z.string(), limit: z.number().optional() }).parse(await c.req.json());
        const skills = await runtime.querySkills(query, limit);
        return c.json(skills);
      });

      app.route('/v1/nar', nar);
    }
  };
}