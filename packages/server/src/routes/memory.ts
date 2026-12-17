import { Hono } from 'hono';
import { z } from 'zod';
import type { CapabilityRoutes } from '../index';
import { createMemory, type MemoryConfig, type MemoryRuntime } from '@senars/memory';

const memoryConfigSchema = z.object({
  maxEpisodes: z.number().optional(),
  maxConcepts: z.number().optional(),
  retentionPolicy: z.enum(['lru', 'importance', 'temporal']).optional()
});

let memoryRuntime: MemoryRuntime | null = null;

export function createMemoryRoutes(config?: MemoryConfig): CapabilityRoutes {
  return {
    mount(app: Hono) {
      const memory = new Hono();

      memory.post('/initialize', async (c) => {
        const cfg = memoryConfigSchema.parse(await c.req.json());
        memoryRuntime = await createMemory({ ...config, ...cfg });
        return c.json({ status: 'initialized', config: memoryRuntime.config });
      });

      memory.post('/episodes', async (c) => {
        if (!memoryRuntime) return c.json({ error: 'Memory not initialized' }, 400);
        const { query, limit, offset } = z.object({ query: z.string().optional(), limit: z.number().optional(), offset: z.number().optional() }).parse(await c.req.json());
        const episodes = await memoryRuntime.queryEpisodes(query, limit, offset);
        return c.json(episodes);
      });

      memory.post('/episodes/store', async (c) => {
        if (!memoryRuntime) return c.json({ error: 'Memory not initialized' }, 400);
        const episode = await c.req.json();
        const id = await memoryRuntime.storeEpisode(episode);
        return c.json({ id });
      });

      memory.get('/concepts', async (c) => {
        if (!memoryRuntime) return c.json({ error: 'Memory not initialized' }, 400);
        const { query, limit } = z.object({ query: z.string().optional(), limit: z.number().optional() }).parse(await c.req.json());
        const concepts = await memoryRuntime.queryConcepts(query, limit);
        return c.json(concepts);
      });

      memory.post('/concepts/store', async (c) => {
        if (!memoryRuntime) return c.json({ error: 'Memory not initialized' }, 400);
        const concept = await c.req.json();
        const id = await memoryRuntime.storeConcept(concept);
        return c.json({ id });
      });

      memory.get('/stats', async (c) => {
        if (!memoryRuntime) return c.json({ error: 'Memory not initialized' }, 400);
        return c.json(memoryRuntime.getStats());
      });

      app.route('/v1/memory', memory);
    }
  };
}