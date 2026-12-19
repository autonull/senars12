import { Hono } from 'hono';
import { z } from 'zod';
import type { CapabilityRoutes, HealthStatus } from '../index';
import { getTenantIsolation } from '../tenant/isolation';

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

const engineRuntimes = new Map<string, EngineRuntime>();

function getEngineRuntime(tenantId: string): EngineRuntime | null {
  return engineRuntimes.get(tenantId) ?? null;
}

function setEngineRuntime(tenantId: string, runtime: EngineRuntime): void {
  engineRuntimes.set(tenantId, runtime);
}

export function createEngineRoutes(config?: any): CapabilityRoutes {
  return {
    async healthCheck(): Promise<HealthStatus> {
      return {
        healthy: true,
        name: 'engine',
        message: 'Capability operational',
        timestamp: Date.now(),
      };
    },

    mount(app: Hono) {
      const engine = new Hono();

      engine.post('/initialize', async (c) => {
        const isolation = getTenantIsolation(c);
        const cfg = engineConfigSchema.parse(await c.req.json());
        const runtime: EngineRuntime = {
          config: { ...config, ...cfg },
          async submitTask(name: string, payload: any, priority?: number) { return `task-${Date.now()}`; },
          async getTask(id: string) { return { id, status: 'pending', name: 'unknown', payload: {} }; },
          async listTasks(status?: string, limit?: number) { return []; },
          async cancelTask(id: string) { },
          getStats() { return { pending: 0, running: 0, completed: 0, failed: 0 }; }
        };
        setEngineRuntime(isolation.tenantId, runtime);
        return c.json({ status: 'initialized', config: runtime.config, tenantId: isolation.tenantId });
      });

      engine.post('/tasks', async (c) => {
        const isolation = getTenantIsolation(c);
        const runtime = getEngineRuntime(isolation.tenantId);
        if (!runtime) return c.json({ error: 'Engine not initialized' }, 400);
        const { name, payload, priority } = z.object({ name: z.string(), payload: z.unknown(), priority: z.number().optional() }).parse(await c.req.json());
        const taskId = await runtime.submitTask(name, payload, priority);
        return c.json({ taskId });
      });

      engine.get('/tasks/:id', async (c) => {
        const isolation = getTenantIsolation(c);
        const runtime = getEngineRuntime(isolation.tenantId);
        if (!runtime) return c.json({ error: 'Engine not initialized' }, 400);
        const task = await runtime.getTask(c.req.param('id'));
        if (!task) return c.json({ error: 'Task not found' }, 404);
        return c.json(task);
      });

      engine.get('/tasks', async (c) => {
        const isolation = getTenantIsolation(c);
        const runtime = getEngineRuntime(isolation.tenantId);
        if (!runtime) return c.json({ error: 'Engine not initialized' }, 400);
        const { status, limit } = z.object({ status: z.string().optional(), limit: z.number().optional() }).parse(await c.req.json());
        const tasks = await runtime.listTasks(status, limit);
        return c.json(tasks);
      });

      engine.post('/tasks/:id/cancel', async (c) => {
        const isolation = getTenantIsolation(c);
        const runtime = getEngineRuntime(isolation.tenantId);
        if (!runtime) return c.json({ error: 'Engine not initialized' }, 400);
        await runtime.cancelTask(c.req.param('id'));
        return c.json({ success: true });
      });

      engine.get('/stats', async (c) => {
        const isolation = getTenantIsolation(c);
        const runtime = getEngineRuntime(isolation.tenantId);
        if (!runtime) return c.json({ error: 'Engine not initialized' }, 400);
        return c.json({ ...runtime.getStats(), tenantId: isolation.tenantId });
      });

      app.route('/v1/engine', engine);
    }
  };
}