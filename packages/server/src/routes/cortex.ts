import { Hono } from 'hono';
import { z } from 'zod';
import type { CapabilityRoutes, HealthStatus } from '../index';
import { getTenantIsolation } from '../tenant/isolation';

interface CortexSynthesizeRequest {
  prompt: string;
  context?: Record<string, any>;
  options?: Record<string, any>;
}

interface CortexSynthesizeResponse {
  text: string;
  events: any[];
}

interface LLMCortex {
  synthesize(request: CortexSynthesizeRequest): Promise<CortexSynthesizeResponse>;
  getState(): any;
  setPromptBuilder(builder: string): void;
  healthCheck(): Promise<HealthStatus>;
}

function createCortexFromLM(lmConfig?: any, promptBuilder?: string): LLMCortex {
  return {
    async healthCheck(): Promise<HealthStatus> {
      return {
        healthy: true,
        name: 'cortex',
        message: 'Capability operational',
        timestamp: Date.now(),
      };
    },

    async synthesize(request: CortexSynthesizeRequest) {
      return { text: `Synthesized: ${request.prompt}`, events: [] };
    },
    getState() { return { initialized: true }; },
    setPromptBuilder(builder: string) { }
  };
}

const cortexConfigSchema = z.object({
  lmConfig: z.record(z.string(), z.unknown()).optional(),
  promptBuilder: z.string().optional()
});

const synthesizeSchema = z.object({
  prompt: z.string(),
  context: z.record(z.string(), z.unknown()).optional(),
  options: z.record(z.string(), z.unknown()).optional()
});

const tenantCortices = new Map<string, LLMCortex>();

function getCortex(tenantId: string): LLMCortex | null {
  return tenantCortices.get(tenantId) ?? null;
}

function setCortex(tenantId: string, cortex: LLMCortex): void {
  tenantCortices.set(tenantId, cortex);
}

export function createCortexRoutes(): CapabilityRoutes {
  return {
    async healthCheck(): Promise<HealthStatus> {
      return {
        healthy: true,
        name: 'cortex',
        message: 'Capability operational',
        timestamp: Date.now(),
      };
    },

    mount(app: Hono) {
      const cortexRoute = new Hono();

      cortexRoute.post('/initialize', async (c) => {
        const isolation = getTenantIsolation(c);
        const { lmConfig, promptBuilder } = cortexConfigSchema.parse(await c.req.json());
        const cctx = createCortexFromLM(lmConfig, promptBuilder);
        setCortex(isolation.tenantId, cctx);
        return c.json({ status: 'initialized', tenantId: isolation.tenantId });
      });

      cortexRoute.post('/synthesize', async (c) => {
        const isolation = getTenantIsolation(c);
        const cctx = getCortex(isolation.tenantId);
        if (!cctx) return c.json({ error: 'Cortex not initialized' }, 400);
        const { prompt, context, options } = synthesizeSchema.parse(await c.req.json());
        const request: CortexSynthesizeRequest = { prompt, context, options };
        const response = await cctx.synthesize(request);
        return c.json({ ...response, tenantId: isolation.tenantId });
      });

      cortexRoute.get('/state', async (c) => {
        const isolation = getTenantIsolation(c);
        const cctx = getCortex(isolation.tenantId);
        if (!cctx) return c.json({ error: 'Cortex not initialized' }, 400);
        return c.json({ ...cctx.getState(), tenantId: isolation.tenantId });
      });

      cortexRoute.post('/prompt-builder', async (c) => {
        const isolation = getTenantIsolation(c);
        const cctx = getCortex(isolation.tenantId);
        if (!cctx) return c.json({ error: 'Cortex not initialized' }, 400);
        const { builder } = z.object({ builder: z.string() }).parse(await c.req.json());
        cctx.setPromptBuilder(builder);
        return c.json({ success: true, tenantId: isolation.tenantId });
      });

      app.route('/v1/cortex', cortexRoute);
    }
  };
}