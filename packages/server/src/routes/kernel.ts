import { Hono } from 'hono';
import { z } from 'zod';
import type { CapabilityRoutes } from '../index';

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

let kernelRuntime: KernelRuntime | null = null;

export function createKernelRoutes(config?: any): CapabilityRoutes {
  return {
    mount(app: Hono) {
      const kernel = new Hono();

      kernel.post('/initialize', async (c) => {
        const cfg = kernelConfigSchema.parse(await c.req.json());
        kernelRuntime = {
          config: { ...config, ...cfg },
          async step(input: string, options?: { budget?: number }) {
            return { input, cycles: 1, derivations: [] };
          },
          getBudgetStatus() { return { used: 0, total: cfg.budget ?? 100 }; },
          getAdmissionStatus() { return { admitted: 0, rejected: 0 }; },
          async admit(concept: any, source: string) { return { admitted: true, concept }; }
        };
        return c.json({ status: 'initialized', config: kernelRuntime.config });
      });

      kernel.post('/step', async (c) => {
        if (!kernelRuntime) return c.json({ error: 'Kernel not initialized' }, 400);
        const { input, budget } = z.object({ input: z.string(), budget: z.number().optional() }).parse(await c.req.json());
        const result = await kernelRuntime.step(input, { budget });
        return c.json(result);
      });

      kernel.get('/budget', async (c) => {
        if (!kernelRuntime) return c.json({ error: 'Kernel not initialized' }, 400);
        return c.json(kernelRuntime.getBudgetStatus());
      });

      kernel.get('/admission', async (c) => {
        if (!kernelRuntime) return c.json({ error: 'Kernel not initialized' }, 400);
        return c.json(kernelRuntime.getAdmissionStatus());
      });

      kernel.post('/admit', async (c) => {
        if (!kernelRuntime) return c.json({ error: 'Kernel not initialized' }, 400);
        const { concept, source } = z.object({ concept: z.unknown(), source: z.string() }).parse(await c.req.json());
        const result = await kernelRuntime.admit(concept, source);
        return c.json(result);
      });

      app.route('/v1/kernel', kernel);
    }
  };
}