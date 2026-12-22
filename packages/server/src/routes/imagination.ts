import { Hono } from 'hono';
import { z } from 'zod';
import type { CapabilityRoutes, HealthStatus } from '../index';
import { getTenantIsolation } from '../tenant/isolation';

interface Scenario {
  id: string;
  profile: string;
  seed?: string;
  config: any;
}

interface CognitiveTreadmill {
  run(steps?: number): Promise<any>;
  getState(): any;
  stop(): void;
  healthCheck(): Promise<HealthStatus>;
}

interface HiddenModelOracle {
  getState(): any;
  expect(input: any): any;
}

function createTreadmill(config?: any): CognitiveTreadmill {
  return {
    async healthCheck(): Promise<HealthStatus> {
      return {
        healthy: true,
        name: 'imagination',
        message: 'Capability operational',
        timestamp: Date.now(),
      };
    },

    async run(steps = 10) { return { steps, results: [] }; },
    getState() { return { running: true, steps: 0 }; },
    stop() { }
  };
}

function generateScenario(profile: string, seed?: string, config?: any): Scenario {
  return { id: `scenario-${Date.now()}`, profile, seed, config };
}

function generateMultipleScenarios(count: number, profile?: string, config?: any): Scenario[] {
  return Array.from({ length: count }, (_, i) => generateScenario(profile ?? 'contradiction_storm', undefined, config));
}

function createOracleFromScenario(scenario: Scenario): HiddenModelOracle {
  return {
    getState() { return { scenario: scenario.id }; },
    expect(input: any) { return { expectation: 'neutral', input }; }
  };
}

const treadmillConfigSchema = z.object({
  config: z.record(z.string(), z.unknown()).optional()
});

const scenarioSchema = z.object({
  profile: z.enum(['contradiction_storm', 'drift', 'induction', 'overload', 'transitive']).optional(),
  seed: z.string().optional(),
  config: z.record(z.string(), z.unknown()).optional()
});

const oracleSchema = z.object({
  scenario: z.unknown()
});

const tenantTreadmills = new Map<string, CognitiveTreadmill>();
const tenantOracles = new Map<string, Map<string, HiddenModelOracle>>();
const tenantScenarios = new Map<string, Map<string, Scenario>>();

function getTreadmill(tenantId: string): CognitiveTreadmill | null {
  return tenantTreadmills.get(tenantId) ?? null;
}

function setTreadmill(tenantId: string, treadmill: CognitiveTreadmill): void {
  tenantTreadmills.set(tenantId, treadmill);
}

function getOracles(tenantId: string): Map<string, HiddenModelOracle> {
  if (!tenantOracles.has(tenantId)) {
    tenantOracles.set(tenantId, new Map());
  }
  return tenantOracles.get(tenantId)!;
}

function getScenarios(tenantId: string): Map<string, Scenario> {
  if (!tenantScenarios.has(tenantId)) {
    tenantScenarios.set(tenantId, new Map());
  }
  return tenantScenarios.get(tenantId)!;
}

export function createImaginationRoutes(): CapabilityRoutes {
  return {
    async healthCheck(): Promise<HealthStatus> {
      return {
        healthy: true,
        name: 'imagination',
        message: 'Capability operational',
        timestamp: Date.now(),
      };
    },

    mount(app: Hono) {
      const imagination = new Hono();

      imagination.post('/treadmill/initialize', async (c) => {
        const isolation = getTenantIsolation(c);
        const { config } = treadmillConfigSchema.parse(await c.req.json());
        const t = createTreadmill(config);
        setTreadmill(isolation.tenantId, t);
        return c.json({ status: 'initialized', tenantId: isolation.tenantId });
      });

      imagination.post('/treadmill/run', async (c) => {
        const isolation = getTenantIsolation(c);
        const t = getTreadmill(isolation.tenantId);
        if (!t) return c.json({ error: 'Treadmill not initialized' }, 400);
        const { steps } = z.object({ steps: z.number().optional() }).parse(await c.req.json());
        const result = await t.run(steps);
        return c.json({ ...result, tenantId: isolation.tenantId });
      });

      imagination.get('/treadmill/state', async (c) => {
        const isolation = getTenantIsolation(c);
        const t = getTreadmill(isolation.tenantId);
        if (!t) return c.json({ error: 'Treadmill not initialized' }, 400);
        return c.json({ ...t.getState(), tenantId: isolation.tenantId });
      });

      imagination.post('/treadmill/stop', async (c) => {
        const isolation = getTenantIsolation(c);
        const t = getTreadmill(isolation.tenantId);
        if (!t) return c.json({ error: 'Treadmill not initialized' }, 400);
        t.stop();
        return c.json({ success: true, tenantId: isolation.tenantId });
      });

      imagination.post('/scenarios/generate', async (c) => {
        const isolation = getTenantIsolation(c);
        const { profile, seed, config } = scenarioSchema.parse(await c.req.json());
        const genConfig = config || {};
        const scenario = profile
          ? generateScenario(profile, seed, genConfig)
          : generateScenario('contradiction_storm', seed, genConfig);
        const id = `scenario_${Date.now()}`;
        getScenarios(isolation.tenantId).set(id, scenario);
        return c.json({ id, scenario, tenantId: isolation.tenantId });
      });

      imagination.post('/scenarios/generate-multiple', async (c) => {
        const isolation = getTenantIsolation(c);
        const { count, profile, config } = z.object({ count: z.number(), profile: z.string().optional(), config: z.record(z.string(), z.unknown()).optional() }).parse(await c.req.json());
        const genConfig = config || {};
        const generated = generateMultipleScenarios(count, profile, genConfig);
        const results = generated.map((s, i) => {
          const id = `scenario_${Date.now()}_${i}`;
          getScenarios(isolation.tenantId).set(id, s);
          return { id, scenario: s };
        });
        return c.json({ scenarios: results, tenantId: isolation.tenantId });
      });

      imagination.get('/scenarios', async (c) => {
        const isolation = getTenantIsolation(c);
        return c.json({ scenarios: Array.from(getScenarios(isolation.tenantId).keys()), tenantId: isolation.tenantId });
      });

      imagination.get('/scenarios/:id', async (c) => {
        const isolation = getTenantIsolation(c);
        const scenario = getScenarios(isolation.tenantId).get(c.req.param('id'));
        if (!scenario) return c.json({ error: 'Not found' }, 404);
        return c.json({ id: c.req.param('id'), scenario, tenantId: isolation.tenantId });
      });

      imagination.delete('/scenarios/:id', async (c) => {
        const isolation = getTenantIsolation(c);
        getScenarios(isolation.tenantId).delete(c.req.param('id'));
        return c.json({ success: true, tenantId: isolation.tenantId });
      });

      imagination.post('/oracles/create', async (c) => {
        const isolation = getTenantIsolation(c);
        const { scenario } = oracleSchema.parse(await c.req.json());
        const oracle = createOracleFromScenario(scenario as Scenario);
        const id = `oracle_${Date.now()}`;
        getOracles(isolation.tenantId).set(id, oracle);
        return c.json({ id, oracle: oracle.getState(), tenantId: isolation.tenantId });
      });

      imagination.get('/oracles', async (c) => {
        const isolation = getTenantIsolation(c);
        return c.json({ oracles: Array.from(getOracles(isolation.tenantId).keys()), tenantId: isolation.tenantId });
      });

      imagination.get('/oracles/:id', async (c) => {
        const isolation = getTenantIsolation(c);
        const oracle = getOracles(isolation.tenantId).get(c.req.param('id'));
        if (!oracle) return c.json({ error: 'Not found' }, 404);
        return c.json({ id: c.req.param('id'), state: oracle.getState(), tenantId: isolation.tenantId });
      });

      imagination.post('/oracles/:id/expect', async (c) => {
        const isolation = getTenantIsolation(c);
        const oracle = getOracles(isolation.tenantId).get(c.req.param('id'));
        if (!oracle) return c.json({ error: 'Not found' }, 404);
        const { input } = z.object({ input: z.unknown() }).parse(await c.req.json());
        const expectation = oracle.expect(input);
        return c.json({ expectation, tenantId: isolation.tenantId });
      });

      imagination.delete('/oracles/:id', async (c) => {
        const isolation = getTenantIsolation(c);
        getOracles(isolation.tenantId).delete(c.req.param('id'));
        return c.json({ success: true, tenantId: isolation.tenantId });
      });

      app.route('/v1/imagine', imagination);
    }
  };
}