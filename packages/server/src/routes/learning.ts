import { Hono } from 'hono';
import { z } from 'zod';
import type { CapabilityRoutes } from '../index';

const learningConfigSchema = z.object({
  learningRate: z.number().optional(),
  batchSize: z.number().optional(),
  maxEpochs: z.number().optional()
});

interface Learner {
  domain: string;
  getState(): any;
  train(data: any): Promise<void>;
}

interface LearnerRegistry {
  register(learner: Learner): void;
  get(domain: string): Learner | undefined;
  list(): string[];
  registerReflex(reflex: any): void;
}

let learnerRegistry: LearnerRegistry | null = null;

export function createLearningRoutes(): CapabilityRoutes {
  return {
    mount(app: Hono) {
      const learning = new Hono();

      learning.post('/initialize', async (c) => {
        const cfg = learningConfigSchema.parse(await c.req.json());
        learnerRegistry = {
          _learners: new Map<string, Learner>(),
          _reflexes: new Map<string, any>(),
          register(learner: Learner) { this._learners.set(learner.domain, learner); },
          get(domain: string) { return this._learners.get(domain); },
          list() { return Array.from(this._learners.keys()); },
          registerReflex(reflex: any) { this._reflexes.set(reflex.trigger, reflex); }
        };
        return c.json({ status: 'initialized', config: cfg });
      });

      learning.post('/learners', async (c) => {
        if (!learnerRegistry) return c.json({ error: 'Learning not initialized' }, 400);
        const { domain, config } = z.object({ domain: z.string(), config: z.record(z.unknown()).optional() }).parse(await c.req.json());
        const learner: Learner = {
          domain,
          config: config ?? {},
          getState() { return { domain: this.domain, config: this.config }; },
          async train(data: any) { }
        };
        learnerRegistry.register(learner);
        return c.json({ success: true, domain });
      });

      learning.get('/learners', async (c) => {
        if (!learnerRegistry) return c.json({ error: 'Learning not initialized' }, 400);
        return c.json({ learners: learnerRegistry.list() });
      });

      learning.get('/learners/:domain', async (c) => {
        if (!learnerRegistry) return c.json({ error: 'Learning not initialized' }, 400);
        const learner = learnerRegistry.get(c.req.param('domain'));
        if (!learner) return c.json({ error: 'Learner not found' }, 404);
        return c.json(learner.getState());
      });

      learning.post('/learners/:domain/train', async (c) => {
        if (!learnerRegistry) return c.json({ error: 'Learning not initialized' }, 400);
        const learner = learnerRegistry.get(c.req.param('domain'));
        if (!learner) return c.json({ error: 'Learner not found' }, 404);
        const { data } = await c.req.json();
        await learner.train(data);
        return c.json({ success: true });
      });

      learning.post('/reflex', async (c) => {
        if (!learnerRegistry) return c.json({ error: 'Learning not initialized' }, 400);
        const { trigger, action } = z.object({ trigger: z.string(), action: z.string() }).parse(await c.req.json());
        learnerRegistry.registerReflex({ trigger, action });
        return c.json({ success: true });
      });

      app.route('/v1/learning', learning);
    }
  };
}