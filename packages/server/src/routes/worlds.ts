import { Hono } from 'hono';
import { z } from 'zod';
import type { CapabilityRoutes, HealthStatus } from '../index';
import { getTenantIsolation } from '../tenant/isolation';

const HABITAT_KINDS = [
  'gridworld',
  'bandit',
  'dialogue',
  'logic',
  'composite',
  'focus',
] as const;

const habitatConfigSchema = z.object({
  id: z.string(),
  name: z.string(),
  kind: z.enum([...HABITAT_KINDS]),
  seed: z.number(),
  maxSteps: z.number(),
  initialState: z.record(z.string(), z.unknown()),
  transition: z.string(),
  reward: z.string(),
  termination: z.record(z.string(), z.unknown()),
  metadata: z.record(z.string(), z.unknown()).optional()
});

const matchSchema = z.object({
  id: z.string(),
  habitat: habitatConfigSchema,
  agents: z.array(z.object({
    id: z.string(),
    name: z.string(),
    kind: z.string(),
    config: z.record(z.string(), z.unknown())
  })),
  type: z.enum(['competitive', 'cooperative', 'mixed']),
  maxEpisodes: z.number(),
  seed: z.number()
});

const tournamentSchema = z.object({
  id: z.string(),
  matches: z.array(matchSchema),
  scoring: z.string(),
  ranking: z.enum(['elo', 'points', 'winrate'])
});

export function createWorldsRoutes(): CapabilityRoutes {
  return {
    async healthCheck(): Promise<HealthStatus> {
      return {
        healthy: true,
        name: 'worlds',
        message: 'Capability operational',
        timestamp: Date.now(),
      };
    },

    mount(app: Hono) {
      const worlds = new Hono();

      worlds.get('/schemas/arena', async (c) => {
        const isolation = getTenantIsolation(c);
        return c.json({
          ArenaId: 'string',
          ArenaAgent: { id: 'string', name: 'string', kind: 'string', config: 'object', habitatStates: 'map', scorecard: 'object' },
          ArenaMatch: { id: 'string', habitat: 'HabitatConfig', agents: 'ArenaAgent[]', type: 'enum', maxEpisodes: 'number', seed: 'number' },
          ArenaTournament: { id: 'string', matches: 'ArenaMatch[]', scoring: 'function', ranking: 'enum' },
          ScoringFunction: 'function(match, results) => Map<string, number>',
          competitiveScoring: 'function',
          tenantId: isolation.tenantId
        });
      });

      worlds.get('/schemas/habitat', async (c) => {
        const isolation = getTenantIsolation(c);
        return c.json({
          HabitatId: 'string',
          HabitatKind: HABITAT_KINDS,
          HabitatConfig: { id: 'HabitatId', name: 'string', kind: 'HabitatKind', seed: 'number', maxSteps: 'number', initialState: 'HabitatState', transition: 'string', reward: 'string', termination: 'TerminationCondition', metadata: 'object' },
          HabitatState: { step: 'number', episode: 'number', entities: 'Map', agent: 'AgentState', env: 'Map', rngState: 'string' },
          EntityState: { type: 'string', position: '{x,y}', properties: 'Map', active: 'boolean' },
          HabitatAction: 'object',
          HabitatStepResult: 'object',
          HabitatRegistry: 'object',
          tenantId: isolation.tenantId
        });
      });

      worlds.get('/schemas/pack', async (c) => {
        const isolation = getTenantIsolation(c);
        return c.json({
          LaneId: 'string',
          PackLaneConfig: 'object',
          LANE_A: 'string',
          defaultLaneAConfig: 'PackLaneConfig',
          PackScheduler: 'object',
          EpisodeResult: 'object',
          Scorecard: 'object',
          tenantId: isolation.tenantId
        });
      });

      worlds.get('/schemas/scorecard', async (c) => {
        const isolation = getTenantIsolation(c);
        return c.json({
          FoldId: 'string',
          EvaluationFold: 'object',
          FoldAggregates: 'object',
          EvaluationCertificate: 'object',
          tenantId: isolation.tenantId
        });
      });

      worlds.get('/schemas/world-packs', async (c) => {
        const isolation = getTenantIsolation(c);
        return c.json({
          WorldProfile: ['world', 'probe', 'curriculum', 'attention'],
          WorldPackConfig: 'object',
          AttentionStrategy: 'object',
          tenantId: isolation.tenantId
        });
      });

      worlds.get('/schemas/mining-lane', async (c) => {
        const isolation = getTenantIsolation(c);
        return c.json({ MiningLaneConfig: 'object', tenantId: isolation.tenantId });
      });

      worlds.get('/schemas/soak', async (c) => {
        const isolation = getTenantIsolation(c);
        return c.json({ SoakConfig: 'object', tenantId: isolation.tenantId });
      });

      worlds.post('/habitats/validate', async (c) => {
        const isolation = getTenantIsolation(c);
        const config = habitatConfigSchema.parse(await c.req.json());
        return c.json({ valid: true, config, tenantId: isolation.tenantId });
      });

      worlds.post('/matches/validate', async (c) => {
        const isolation = getTenantIsolation(c);
        const match = matchSchema.parse(await c.req.json());
        return c.json({ valid: true, match, tenantId: isolation.tenantId });
      });

      worlds.post('/tournaments/validate', async (c) => {
        const isolation = getTenantIsolation(c);
        const tournament = tournamentSchema.parse(await c.req.json());
        return c.json({ valid: true, tournament, tenantId: isolation.tenantId });
      });

      worlds.post('/scoring/competitive', async (c) => {
        const isolation = getTenantIsolation(c);
        const { match, results } = z.object({ match: matchSchema, results: z.record(z.string(), z.array(z.unknown())) }).parse(await c.req.json());
        return c.json({ message: 'Scoring function registered', scoring: 'competitive', tenantId: isolation.tenantId });
      });

      app.route('/v1/worlds', worlds);
    }
  };
}