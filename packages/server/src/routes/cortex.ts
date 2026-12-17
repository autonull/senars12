import { Hono } from 'hono';
import { z } from 'zod';
import type { CapabilityRoutes } from '../index';
import {
  createCortexFromLM,
  LLMCortex,
  type CortexSynthesizeRequest,
  type CortexSynthesizeResponse,
  type PromptBuilder
} from '@senars/cortex';

const cortexConfigSchema = z.object({
  lmConfig: z.record(z.unknown()).optional(),
  promptBuilder: z.string().optional()
});

const synthesizeSchema = z.object({
  prompt: z.string(),
  context: z.record(z.unknown()).optional(),
  options: z.record(z.unknown()).optional()
});

let cortex: LLMCortex | null = null;

export function createCortexRoutes(): CapabilityRoutes {
  return {
    mount(app: Hono) {
      const cortexRoute = new Hono();

      cortexRoute.post('/initialize', async (c) => {
        const { lmConfig, promptBuilder } = cortexConfigSchema.parse(await c.req.json());
        cortex = createCortexFromLM(lmConfig, promptBuilder);
        return c.json({ status: 'initialized' });
      });

      cortexRoute.post('/synthesize', async (c) => {
        if (!cortex) return c.json({ error: 'Cortex not initialized' }, 400);
        const { prompt, context, options } = synthesizeSchema.parse(await c.req.json());
        const request: CortexSynthesizeRequest = { prompt, context, options };
        const response: CortexSynthesizeResponse = await cortex.synthesize(request);
        return c.json(response);
      });

      cortexRoute.get('/state', async (c) => {
        if (!cortex) return c.json({ error: 'Cortex not initialized' }, 400);
        return c.json(cortex.getState());
      });

      cortexRoute.post('/prompt-builder', async (c) => {
        if (!cortex) return c.json({ error: 'Cortex not initialized' }, 400);
        const { builder } = z.object({ builder: z.string() }).parse(await c.req.json());
        cortex.setPromptBuilder(builder);
        return c.json({ success: true });
      });

      app.route('/v1/cortex', cortexRoute);
    }
  };
}