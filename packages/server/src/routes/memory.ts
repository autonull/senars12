import { Hono } from 'hono';
import { z } from 'zod';
import type { CapabilityRoutes, HealthStatus } from '../index';
import { getTenantIsolation } from '../tenant/isolation';

const memoryConfigSchema = z.object({
  maxEpisodes: z.number().optional(),
  maxConcepts: z.number().optional(),
  retentionPolicy: z.enum(['lru', 'importance', 'temporal']).optional()
});

interface MemoryRuntime {
  config: any;
  queryEpisodes(tenantId: string, query?: string, limit?: number, offset?: number): Promise<any[]>;
  storeEpisode(tenantId: string, episode: any): Promise<string>;
  queryConcepts(tenantId: string, query?: string, limit?: number): Promise<any[]>;
  storeConcept(tenantId: string, concept: any): Promise<string>;
  getStats(tenantId: string): any;
}

const memoryRuntimes = new Map<string, MemoryRuntime>();

function getMemoryRuntime(tenantId: string): MemoryRuntime | null {
  return memoryRuntimes.get(tenantId) ?? null;
}

function setMemoryRuntime(tenantId: string, runtime: MemoryRuntime): void {
  memoryRuntimes.set(tenantId, runtime);
}

export function createMemoryRoutes(config?: any): CapabilityRoutes {
  return {
    async healthCheck(): Promise<HealthStatus> {
      return {
        healthy: true,
        name: 'memory',
        message: 'Capability operational',
        timestamp: Date.now(),
      };
    },

    mount(app: Hono) {
      const memory = new Hono();

      memory.post('/initialize', async (c) => {
        const isolation = getTenantIsolation(c);
        const cfg = memoryConfigSchema.parse(await c.req.json());
        const runtime: MemoryRuntime = {
          config: { ...config, ...cfg },
          async queryEpisodes(tenantId, query, limit, offset) { return []; },
          async storeEpisode(tenantId, episode) { return isolation.isolateKey(`episode:${Date.now()}`); },
          async queryConcepts(tenantId, query, limit) { return []; },
          async storeConcept(tenantId, concept) { return isolation.isolateKey(`concept:${Date.now()}`); },
          getStats(tenantId) { return { episodes: 0, concepts: 0 }; }
        };
        setMemoryRuntime(isolation.tenantId, runtime);
        return c.json({ status: 'initialized', config: runtime.config, tenantId: isolation.tenantId });
      });

      memory.post('/episodes', async (c) => {
        const isolation = getTenantIsolation(c);
        const runtime = getMemoryRuntime(isolation.tenantId);
        if (!runtime) return c.json({ error: 'Memory not initialized' }, 400);
        const { query, limit, offset } = z.object({ query: z.string().optional(), limit: z.number().optional(), offset: z.number().optional() }).parse(await c.req.json());
        const episodes = await runtime.queryEpisodes(isolation.tenantId, query, limit, offset);
        return c.json(episodes);
      });

      memory.post('/episodes/store', async (c) => {
        const isolation = getTenantIsolation(c);
        const runtime = getMemoryRuntime(isolation.tenantId);
        if (!runtime) return c.json({ error: 'Memory not initialized' }, 400);
        const episode = await c.req.json();
        const id = await runtime.storeEpisode(isolation.tenantId, episode);
        isolation.recordUsage({ episodes: 1 });
        return c.json({ id, tenantId: isolation.tenantId });
      });

      memory.get('/concepts', async (c) => {
        const isolation = getTenantIsolation(c);
        const runtime = getMemoryRuntime(isolation.tenantId);
        if (!runtime) return c.json({ error: 'Memory not initialized' }, 400);
        const query = c.req.query('query');
        const limit = c.req.query('limit') ? parseInt(c.req.query('limit')!, 10) : undefined;
        const concepts = await runtime.queryConcepts(isolation.tenantId, query, limit);
        return c.json(concepts);
      });

      memory.post('/concepts/store', async (c) => {
        const isolation = getTenantIsolation(c);
        const runtime = getMemoryRuntime(isolation.tenantId);
        if (!runtime) return c.json({ error: 'Memory not initialized' }, 400);
        const concept = await c.req.json();
        const id = await runtime.storeConcept(isolation.tenantId, concept);
        isolation.recordUsage({ concepts: 1 });
        return c.json({ id, tenantId: isolation.tenantId });
      });

      memory.get('/stats', async (c) => {
        const isolation = getTenantIsolation(c);
        const runtime = getMemoryRuntime(isolation.tenantId);
        if (!runtime) return c.json({ error: 'Memory not initialized' }, 400);
        return c.json({ ...runtime.getStats(isolation.tenantId), tenantId: isolation.tenantId });
      });

      app.route('/v1/memory', memory);
    }
  };
}