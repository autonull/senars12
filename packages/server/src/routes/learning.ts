import { Hono } from 'hono';
import { z } from 'zod';
import type { CapabilityRoutes, HealthStatus } from '../index';
import { getTenantIsolation } from '../tenant/isolation';

const learningConfigSchema = z.object({
  learningRate: z.number().optional(),
  batchSize: z.number().optional(),
  maxEpochs: z.number().optional()
});

interface Learner {
  domain: string;
  config?: Record<string, unknown>;
  getState(): any;
  train(data: any): Promise<void>;
}

interface LearnerRegistry {
  _learners: Map<string, Learner>;
  _reflexes: Map<string, any>;
  register(learner: Learner): void;
  get(domain: string): Learner | undefined;
  list(): string[];
  registerReflex(reflex: any): void;
}

const learnerRegistries = new Map<string, LearnerRegistry>();

function getLearnerRegistry(tenantId: string): LearnerRegistry | null {
  return learnerRegistries.get(tenantId) ?? null;
}

function setLearnerRegistry(tenantId: string, registry: LearnerRegistry): void {
  learnerRegistries.set(tenantId, registry);
}

export function createLearningRoutes(): CapabilityRoutes {
  return {
    async healthCheck(): Promise<HealthStatus> {
      return {
        healthy: true,
        name: 'learning',
        message: 'Capability operational',
        timestamp: Date.now(),
      };
    },

    mount(app: Hono) {
      const learning = new Hono();

      learning.post('/initialize', async (c) => {
        const isolation = getTenantIsolation(c);
        const cfg = learningConfigSchema.parse(await c.req.json());
        const registry: LearnerRegistry = {
          _learners: new Map<string, Learner>(),
          _reflexes: new Map<string, any>(),
          register(learner: Learner) { this._learners.set(learner.domain, learner); },
          get(domain: string) { return this._learners.get(domain); },
          list() { return Array.from(this._learners.keys()); },
          registerReflex(reflex: any) { this._reflexes.set(reflex.trigger, reflex); }
        };
        setLearnerRegistry(isolation.tenantId, registry);
        return c.json({ status: 'initialized', config: cfg, tenantId: isolation.tenantId });
      });

      learning.post('/learners', async (c) => {
        const isolation = getTenantIsolation(c);
        const registry = getLearnerRegistry(isolation.tenantId);
        if (!registry) return c.json({ error: 'Learning not initialized' }, 400);
        const { domain, config } = z.object({ domain: z.string(), config: z.record(z.string(), z.unknown()).optional() }).parse(await c.req.json());
        const learner: Learner = {
          domain,
          config: config ?? {},
          getState() { return { domain: this.domain, config: this.config }; },
          async train(data: any) { }
        };
        registry.register(learner);
        return c.json({ success: true, domain, tenantId: isolation.tenantId });
      });

      learning.get('/learners', async (c) => {
        const isolation = getTenantIsolation(c);
        const registry = getLearnerRegistry(isolation.tenantId);
        if (!registry) return c.json({ error: 'Learning not initialized' }, 400);
        return c.json({ learners: registry.list(), tenantId: isolation.tenantId });
      });

      learning.get('/learners/:domain', async (c) => {
        const isolation = getTenantIsolation(c);
        const registry = getLearnerRegistry(isolation.tenantId);
        if (!registry) return c.json({ error: 'Learning not initialized' }, 400);
        const learner = registry.get(c.req.param('domain'));
        if (!learner) return c.json({ error: 'Learner not found' }, 404);
        return c.json({ ...learner.getState(), tenantId: isolation.tenantId });
      });

      learning.post('/learners/:domain/train', async (c) => {
        const isolation = getTenantIsolation(c);
        const registry = getLearnerRegistry(isolation.tenantId);
        if (!registry) return c.json({ error: 'Learning not initialized' }, 400);
        const learner = registry.get(c.req.param('domain'));
        if (!learner) return c.json({ error: 'Learner not found' }, 404);
        const { data } = await c.req.json();
        await learner.train(data);
        return c.json({ success: true, tenantId: isolation.tenantId });
      });

      learning.post('/reflex', async (c) => {
        const isolation = getTenantIsolation(c);
        const registry = getLearnerRegistry(isolation.tenantId);
        if (!registry) return c.json({ error: 'Learning not initialized' }, 400);
        const { trigger, action } = z.object({ trigger: z.string(), action: z.string() }).parse(await c.req.json());
        registry.registerReflex({ trigger, action });
        return c.json({ success: true, tenantId: isolation.tenantId });
      });

      app.route('/v1/learning', learning);
    }
  };
}