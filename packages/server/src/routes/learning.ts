import { Hono } from 'hono';
import { z } from 'zod';
import type { CapabilityRoutes } from '../index';
import { LearnerRegistry, DomainLearner, ReflexLearner } from '@senars/learning';

const learningConfigSchema = z.object({
  learningRate: z.number().optional(),
  batchSize: z.number().optional(),
  maxEpochs: z.number().optional()
});

let learnerRegistry: LearnerRegistry | null = null;

export function createLearningRoutes(): CapabilityRoutes {
  return {
    mount(app: Hono) {
      const learning = new Hono();

      learning.post('/initialize', async (c) => {
        const cfg = learningConfigSchema.parse(await c.req.json());
        learnerRegistry = new LearnerRegistry();
        return c.json({ status: 'initialized', config: cfg });
      });

      learning.post('/learners', async (c) => {
        if (!learnerRegistry) return c.json({ error: 'Learning not initialized' }, 400);
        const { domain, config } = z.object({ domain: z.string(), config: z.record(z.unknown()).optional() }).parse(await c.req.json());
        const learner = new DomainLearner(domain, config);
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
        const reflex = new ReflexLearner(trigger, action);
        learnerRegistry.registerReflex(reflex);
        return c.json({ success: true });
      });

      app.route('/v1/learning', learning);
    }
  };
}