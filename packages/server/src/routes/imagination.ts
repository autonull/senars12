import { Hono } from 'hono';
import { z } from 'zod';
import type { CapabilityRoutes } from '../index';
import {
  CognitiveTreadmill,
  createTreadmill,
  HiddenModelOracle,
  createOracleFromScenario,
  createContradictionStormScenario,
  createDriftScenario,
  createInductionScenario,
  createOverloadScenario,
  createTransitiveScenario,
  generateMultipleScenarios,
  generateScenario,
  ScenarioGenerator,
  type Scenario,
  type ScenarioProfile,
  type TreadmillConfig,
  type GeneratorConfig
} from '@senars/imagination';

const treadmillConfigSchema = z.object({
  config: z.record(z.unknown()).optional()
});

const scenarioSchema = z.object({
  profile: z.enum(['contradiction_storm', 'drift', 'induction', 'overload', 'transitive']).optional(),
  seed: z.string().optional(),
  config: z.record(z.unknown()).optional()
});

const oracleSchema = z.object({
  scenario: z.unknown()
});

let treadmill: CognitiveTreadmill | null = null;
const oracles = new Map<string, HiddenModelOracle>();
const scenarios = new Map<string, Scenario>();

export function createImaginationRoutes(): CapabilityRoutes {
  return {
    mount(app: Hono) {
      const imagination = new Hono();

      imagination.post('/treadmill/initialize', async (c) => {
        const { config } = treadmillConfigSchema.parse(await c.req.json());
        treadmill = createTreadmill(config);
        return c.json({ status: 'initialized' });
      });

      imagination.post('/treadmill/run', async (c) => {
        if (!treadmill) return c.json({ error: 'Treadmill not initialized' }, 400);
        const { steps } = z.object({ steps: z.number().optional() }).parse(await c.req.json());
        const result = await treadmill.run(steps);
        return c.json(result);
      });

      imagination.get('/treadmill/state', async (c) => {
        if (!treadmill) return c.json({ error: 'Treadmill not initialized' }, 400);
        return c.json(treadmill.getState());
      });

      imagination.post('/treadmill/stop', async (c) => {
        if (!treadmill) return c.json({ error: 'Treadmill not initialized' }, 400);
        treadmill.stop();
        return c.json({ success: true });
      });

      imagination.post('/scenarios/generate', async (c) => {
        const { profile, seed, config } = scenarioSchema.parse(await c.req.json());
        const genConfig: GeneratorConfig = config || {};
        const scenario = profile
          ? generateScenario(profile, seed, genConfig)
          : generateScenario('contradiction_storm', seed, genConfig);
        const id = `scenario_${Date.now()}`;
        scenarios.set(id, scenario);
        return c.json({ id, scenario });
      });

      imagination.post('/scenarios/generate-multiple', async (c) => {
        const { count, profile, config } = z.object({ count: z.number(), profile: z.string().optional(), config: z.record(z.unknown()).optional() }).parse(await c.req.json());
        const genConfig: GeneratorConfig = config || {};
        const generated = generateMultipleScenarios(count, profile, genConfig);
        const results = generated.map((s, i) => {
          const id = `scenario_${Date.now()}_${i}`;
          scenarios.set(id, s);
          return { id, scenario: s };
        });
        return c.json({ scenarios: results });
      });

      imagination.get('/scenarios', async (c) => {
        return c.json({ scenarios: Array.from(scenarios.keys()) });
      });

      imagination.get('/scenarios/:id', async (c) => {
        const scenario = scenarios.get(c.req.param('id'));
        if (!scenario) return c.json({ error: 'Not found' }, 404);
        return c.json({ id: c.req.param('id'), scenario });
      });

      imagination.delete('/scenarios/:id', async (c) => {
        scenarios.delete(c.req.param('id'));
        return c.json({ success: true });
      });

      imagination.post('/oracles/create', async (c) => {
        const { scenario } = oracleSchema.parse(await c.req.json());
        const oracle = createOracleFromScenario(scenario);
        const id = `oracle_${Date.now()}`;
        oracles.set(id, oracle);
        return c.json({ id, oracle: oracle.getState() });
      });

      imagination.get('/oracles', async (c) => {
        return c.json({ oracles: Array.from(oracles.keys()) });
      });

      imagination.get('/oracles/:id', async (c) => {
        const oracle = oracles.get(c.req.param('id'));
        if (!oracle) return c.json({ error: 'Not found' }, 404);
        return c.json({ id: c.req.param('id'), state: oracle.getState() });
      });

      imagination.post('/oracles/:id/expect', async (c) => {
        const oracle = oracles.get(c.req.param('id'));
        if (!oracle) return c.json({ error: 'Not found' }, 404);
        const { input } = z.object({ input: z.unknown() }).parse(await c.req.json());
        const expectation = oracle.expect(input);
        return c.json({ expectation });
      });

      imagination.delete('/oracles/:id', async (c) => {
        oracles.delete(c.req.param('id'));
        return c.json({ success: true });
      });

      app.route('/v1/imagine', imagination);
    }
  };
}