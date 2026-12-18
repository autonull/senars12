import { Hono } from 'hono';
import { z } from 'zod';
import type { CapabilityRoutes } from '../index';

interface DialogueCapture {
  onExchange(input: any): Promise<string>;
  episodic: any;
}

interface Reconsolidator {
  reconsolidate(n: number): Promise<any>;
}

function createDialogueCapture(): DialogueCapture {
  return {
    episodic: {},
    async onExchange(input: any) {
      return `turn-${Date.now()}`;
    }
  };
}

function createReconsolidator(): Reconsolidator {
  return {
    async reconsolidate(n: number) {
      return { consolidated: n, items: [] };
    }
  };
}

async function retrospect(sessionId: string, episodic: any, options?: { limit?: number }): Promise<any> {
  return { sessionId, memories: [], limit: options?.limit ?? 10 };
}

async function selectProbes(source: string, options?: { kinds?: string[]; limit?: number }): Promise<any[]> {
  return [];
}

const captureSchema = z.object({
  sessionId: z.string(),
  userId: z.string(),
  exchange: z.object({
    user: z.string(),
    assistant: z.string(),
    tools: z.array(z.unknown()).optional()
  })
});

const retrospectSchema = z.object({
  sessionId: z.string(),
  limit: z.number().optional()
});

const reconsolidateSchema = z.object({
  n: z.number().default(10)
});

const probesSchema = z.object({
  source: z.string(),
  kinds: z.array(z.string()).optional(),
  limit: z.number().optional()
});

export function createDialogueRoutes(): CapabilityRoutes {
  const capture = createDialogueCapture();
  const reconsolidator = createReconsolidator();

  return {
    mount(app: Hono) {
      const dialogue = new Hono();

      dialogue.post('/capture', async (c) => {
        const input = captureSchema.parse(await c.req.json());
        const turnId = await capture.onExchange(input);
        return c.json({ turnId });
      });

      dialogue.post('/retrospect', async (c) => {
        const { sessionId, limit } = retrospectSchema.parse(await c.req.json());
        const retrospective = await retrospect(sessionId, capture.episodic, { limit });
        return c.json(retrospective);
      });

      dialogue.post('/reconsolidate', async (c) => {
        const { n } = reconsolidateSchema.parse(await c.req.json());
        const result = await reconsolidator.reconsolidate(n);
        return c.json(result);
      });

      dialogue.post('/probes', async (c) => {
        const opts = probesSchema.parse(await c.req.json());
        const probes = await selectProbes(opts.source, opts);
        return c.json(probes);
      });

      app.route('/v1/dialogue', dialogue);
    }
  };
}