import { Hono } from 'hono';
import { z } from 'zod';
import type { CapabilityRoutes, HealthStatus } from '../index';
import { getTenantIsolation } from '../tenant/isolation';

const kernelConfigSchema = z.object({
  maxCycles: z.number().optional(),
  budget: z.number().optional(),
  admissionThreshold: z.number().optional()
});

interface KernelRuntime {
  config: any;
  step(input: string, options?: { budget?: number }): Promise<any>;
  getBudgetStatus(): any;
  getAdmissionStatus(): any;
  admit(concept: any, source: string): Promise<any>;
}

const kernelRuntimes = new Map<string, KernelRuntime>();

function getKernelRuntime(tenantId: string): KernelRuntime | null {
  return kernelRuntimes.get(tenantId) ?? null;
}

function setKernelRuntime(tenantId: string, runtime: KernelRuntime): void {
  kernelRuntimes.set(tenantId, runtime);
}

export function createKernelRoutes(config?: any): CapabilityRoutes {
  return {
    mount(app: Hono) {
      const kernel = new Hono();

      kernel.post('/initialize', async (c) => {
        const isolation = getTenantIsolation(c);
        const cfg = kernelConfigSchema.parse(await c.req.json());
        const runtime: KernelRuntime = {
          config: { ...config, ...cfg },
          async step(input: string, options?: { budget?: number }) {
            return { input, cycles: 1, derivations: [] };
          },
          getBudgetStatus() { return { used: 0, total: cfg.budget ?? 100 }; },
          getAdmissionStatus() { return { admitted: 0, rejected: 0 }; },
          async admit(concept: any, source: string) { return { admitted: true, concept }; }
        };
        setKernelRuntime(isolation.tenantId, runtime);
        return c.json({ status: 'initialized', config: runtime.config, tenantId: isolation.tenantId });
      });

      kernel.post('/step', async (c) => {
        const isolation = getTenantIsolation(c);
        const runtime = getKernelRuntime(isolation.tenantId);
        if (!runtime) return c.json({ error: 'Kernel not initialized' }, 400);
        const { input, budget } = z.object({ input: z.string(), budget: z.number().optional() }).parse(await c.req.json());
        const result = await runtime.step(input, { budget });
        return c.json(result);
      });

      kernel.get('/budget', async (c) => {
        const isolation = getTenantIsolation(c);
        const runtime = getKernelRuntime(isolation.tenantId);
        if (!runtime) return c.json({ error: 'Kernel not initialized' }, 400);
        return c.json({ ...runtime.getBudgetStatus(), tenantId: isolation.tenantId });
      });

      kernel.get('/admission', async (c) => {
        const isolation = getTenantIsolation(c);
        const runtime = getKernelRuntime(isolation.tenantId);
        if (!runtime) return c.json({ error: 'Kernel not initialized' }, 400);
        return c.json({ ...runtime.getAdmissionStatus(), tenantId: isolation.tenantId });
      });

      kernel.post('/admit', async (c) => {
        const isolation = getTenantIsolation(c);
        const runtime = getKernelRuntime(isolation.tenantId);
        if (!runtime) return c.json({ error: 'Kernel not initialized' }, 400);
        const { concept, source } = z.object({ concept: z.unknown(), source: z.string() }).parse(await c.req.json());
        const result = await runtime.admit(concept, source);
        return c.json({ ...result, tenantId: isolation.tenantId });
      });

      app.route('/v1/kernel', kernel);
    },
    async healthCheck(): Promise<HealthStatus> {
      const runtimeCount = kernelRuntimes.size;
      return {
        healthy: true,
        name: 'kernel',
        message: `${runtimeCount} kernel runtime(s) active`,
        details: { runtimeCount },
        timestamp: Date.now(),
      };
    },
  };
}