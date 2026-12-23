import { Hono } from 'hono';
import { z } from 'zod';
import type { CapabilityRoutes, HealthStatus } from '../index';
import { getTenantIsolation } from '../tenant/isolation';

const GAME_KINDS = [
  'gridworld',
  'bandit',
  'dialogue',
  'logic',
  'composite',
  'focus',
] as const;

const gameConfigSchema = z.object({
  id: z.string(),
  name: z.string(),
  kind: z.enum([...GAME_KINDS]),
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
  game: gameConfigSchema,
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

export function createGamesRoutes(): CapabilityRoutes {
  return {
    async healthCheck(): Promise<HealthStatus> {
      return {
        healthy: true,
        name: 'games',
        message: 'Capability operational',
        timestamp: Date.now(),
      };
    },

    mount(app: Hono) {
      const games = new Hono();

      games.get('/schemas/arena', async (c) => {
        const isolation = getTenantIsolation(c);
        return c.json({
          ArenaId: 'string',
          ArenaAgent: { id: 'string', name: 'string', kind: 'string', config: 'object', gameStates: 'map', scorecard: 'object' },
          ArenaMatch: { id: 'string', game: 'GameConfig', agents: 'ArenaAgent[]', type: 'enum', maxEpisodes: 'number', seed: 'number' },
          ArenaTournament: { id: 'string', matches: 'ArenaMatch[]', scoring: 'function', ranking: 'enum' },
          ScoringFunction: 'function(match, results) => Map<string, number>',
          competitiveScoring: 'function',
          tenantId: isolation.tenantId
        });
      });

      games.get('/schemas/game', async (c) => {
        const isolation = getTenantIsolation(c);
        return c.json({
          GameId: 'string',
          GameKind: GAME_KINDS,
          GameConfig: { id: 'GameId', name: 'string', kind: 'GameKind', seed: 'number', maxSteps: 'number', initialState: 'GameState', transition: 'string', reward: 'string', termination: 'TerminationCondition', metadata: 'object' },
          GameState: { step: 'number', episode: 'number', entities: 'Map', agent: 'AgentState', env: 'Map', rngState: 'string' },
          EntityState: { type: 'string', position: '{x,y}', properties: 'Map', active: 'boolean' },
          GameAction: 'object',
          GameStepResult: 'object',
          GameRegistry: 'object',
          tenantId: isolation.tenantId
        });
      });

      games.get('/schemas/pack', async (c) => {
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

      games.get('/schemas/scorecard', async (c) => {
        const isolation = getTenantIsolation(c);
        return c.json({
          FoldId: 'string',
          EvaluationFold: 'object',
          FoldAggregates: 'object',
          EvaluationCertificate: 'object',
          tenantId: isolation.tenantId
        });
      });

      games.get('/schemas/game-packs', async (c) => {
        const isolation = getTenantIsolation(c);
        return c.json({
          GameProfile: ['game', 'probe', 'curriculum', 'attention'],
          GamePackConfig: 'object',
          AttentionStrategy: 'object',
          tenantId: isolation.tenantId
        });
      });

      games.get('/schemas/mining-lane', async (c) => {
        const isolation = getTenantIsolation(c);
        return c.json({ MiningLaneConfig: 'object', tenantId: isolation.tenantId });
      });

      games.get('/schemas/soak', async (c) => {
        const isolation = getTenantIsolation(c);
        return c.json({ SoakConfig: 'object', tenantId: isolation.tenantId });
      });

      games.post('/games/validate', async (c) => {
        const isolation = getTenantIsolation(c);
        const config = gameConfigSchema.parse(await c.req.json());
        return c.json({ valid: true, config, tenantId: isolation.tenantId });
      });

      games.post('/matches/validate', async (c) => {
        const isolation = getTenantIsolation(c);
        const match = matchSchema.parse(await c.req.json());
        return c.json({ valid: true, match, tenantId: isolation.tenantId });
      });

      games.post('/tournaments/validate', async (c) => {
        const isolation = getTenantIsolation(c);
        const tournament = tournamentSchema.parse(await c.req.json());
        return c.json({ valid: true, tournament, tenantId: isolation.tenantId });
      });

      games.post('/scoring/competitive', async (c) => {
        const isolation = getTenantIsolation(c);
        const { match, results } = z.object({ match: matchSchema, results: z.record(z.string(), z.array(z.unknown())) }).parse(await c.req.json());
        return c.json({ message: 'Scoring function registered', scoring: 'competitive', tenantId: isolation.tenantId });
      });

      app.route('/v1/games', games);
    }
  };
}