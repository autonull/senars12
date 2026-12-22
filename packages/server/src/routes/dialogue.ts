import { Hono } from 'hono';
import { z } from 'zod';
import type { CapabilityRoutes, HealthStatus } from '../index';
import { getTenantIsolation } from '../tenant/isolation';

interface DialogueCapture {
  onExchange(tenantId: string, input: any): Promise<string>;
  episodic: Map<string, any>;
  healthCheck(): Promise<HealthStatus>;
}

interface Reconsolidator {
  reconsolidate(tenantId: string, n: number): Promise<any>;
}

function createDialogueCapture(): DialogueCapture {
  return {
    async healthCheck(): Promise<HealthStatus> {
      return {
        healthy: true,
        name: 'dialogue',
        message: 'Capability operational',
        timestamp: Date.now(),
      };
    },

    episodic: new Map(),
    async onExchange(tenantId: string, input: any) {
      return `turn-${Date.now()}`;
    }
  };
}

function createReconsolidator(): Reconsolidator {
  return {
    async reconsolidate(tenantId: string, n: number) {
      return { consolidated: n, items: [] };
    }
  };
}

async function retrospect(tenantId: string, sessionId: string, episodic: Map<string, any>, options?: { limit?: number }): Promise<any> {
  return { sessionId, memories: [], limit: options?.limit ?? 10 };
}

async function selectProbes(tenantId: string, source: string, options?: { kinds?: string[]; limit?: number }): Promise<any[]> {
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
    async healthCheck(): Promise<HealthStatus> {
      return {
        healthy: true,
        name: 'dialogue',
        message: 'Capability operational',
        timestamp: Date.now(),
      };
    },

    mount(app: Hono) {
      const dialogue = new Hono();

      dialogue.post('/capture', async (c) => {
        const isolation = getTenantIsolation(c);
        const input = captureSchema.parse(await c.req.json());
        const turnId = await capture.onExchange(isolation.tenantId, input);
        return c.json({ turnId, tenantId: isolation.tenantId });
      });

      dialogue.post('/retrospect', async (c) => {
        const isolation = getTenantIsolation(c);
        const { sessionId, limit } = retrospectSchema.parse(await c.req.json());
        const retrospective = await retrospect(isolation.tenantId, sessionId, capture.episodic, { limit });
        return c.json({ ...retrospective, tenantId: isolation.tenantId });
      });

      dialogue.post('/reconsolidate', async (c) => {
        const isolation = getTenantIsolation(c);
        const { n } = reconsolidateSchema.parse(await c.req.json());
        const result = await reconsolidator.reconsolidate(isolation.tenantId, n);
        return c.json({ ...result, tenantId: isolation.tenantId });
      });

      dialogue.post('/probes', async (c) => {
        const isolation = getTenantIsolation(c);
        const opts = probesSchema.parse(await c.req.json());
        const probes = await selectProbes(isolation.tenantId, opts.source, opts);
        return c.json({ probes, tenantId: isolation.tenantId });
      });

      app.route('/v1/dialogue', dialogue);
    }
  };
}