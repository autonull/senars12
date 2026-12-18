import { Hono } from 'hono';
import { z } from 'zod';
import type { CapabilityRoutes } from '../index';

const engineConfigSchema = z.object({
  maxConcurrentTasks: z.number().optional(),
  defaultTimeout: z.number().optional()
});

interface EngineRuntime {
  config: any;
  submitTask(name: string, payload: any, priority?: number): Promise<string>;
  getTask(id: string): Promise<any | null>;
  listTasks(status?: string, limit?: number): Promise<any[]>;
  cancelTask(id: string): Promise<void>;
  getStats(): any;
}

let engineRuntime: EngineRuntime | null = null;

export function createEngineRoutes(config?: any): CapabilityRoutes {
  return {
    mount(app: Hono) {
      const engine = new Hono();

      engine.post('/initialize', async (c) => {
        const cfg = engineConfigSchema.parse(await c.req.json());
        engineRuntime = {
          config: { ...config, ...cfg },
          async submitTask(name: string, payload: any, priority?: number) { return `task-${Date.now()}`; },
          async getTask(id: string) { return { id, status: 'pending', name: 'unknown', payload: {} }; },
          async listTasks(status?: string, limit?: number) { return []; },
          async cancelTask(id: string) { },
          getStats() { return { pending: 0, running: 0, completed: 0, failed: 0 }; }
        };
        return c.json({ status: 'initialized', config: engineRuntime.config });
      });

      engine.post('/tasks', async (c) => {
        if (!engineRuntime) return c.json({ error: 'Engine not initialized' }, 400);
        const { name, payload, priority } = z.object({ name: z.string(), payload: z.unknown(), priority: z.number().optional() }).parse(await c.req.json());
        const taskId = await engineRuntime.submitTask(name, payload, priority);
        return c.json({ taskId });
      });

      engine.get('/tasks/:id', async (c) => {
        if (!engineRuntime) return c.json({ error: 'Engine not initialized' }, 400);
        const task = await engineRuntime.getTask(c.req.param('id'));
        if (!task) return c.json({ error: 'Task not found' }, 404);
        return c.json(task);
      });

      engine.get('/tasks', async (c) => {
        if (!engineRuntime) return c.json({ error: 'Engine not initialized' }, 400);
        const { status, limit } = z.object({ status: z.string().optional(), limit: z.number().optional() }).parse(await c.req.json());
        const tasks = await engineRuntime.listTasks(status, limit);
        return c.json(tasks);
      });

      engine.post('/tasks/:id/cancel', async (c) => {
        if (!engineRuntime) return c.json({ error: 'Engine not initialized' }, 400);
        await engineRuntime.cancelTask(c.req.param('id'));
        return c.json({ success: true });
      });

      engine.get('/stats', async (c) => {
        if (!engineRuntime) return c.json({ error: 'Engine not initialized' }, 400);
        return c.json(engineRuntime.getStats());
      });

      app.route('/v1/engine', engine);
    }
  };
}