import { Hono } from 'hono';
import { z } from 'zod';
import type { CapabilityRoutes } from '../index';
import type {
  ArenaId,
  ArenaAgent,
  ArenaMatch,
  ArenaTournament,
  ScoringFunction,
  competitiveScoring
} from '@senars/worlds/arena';
import type {
  HabitatId,
  HabitatKind,
  HABITAT_KINDS,
  HabitatConfig,
  HabitatState,
  EntityState,
  AgentState,
  TerminationCondition,
  HabitatAction,
  HabitatStepResult,
  HabitatRegistry
} from '@senars/worlds/habitat';
import type {
  LaneId,
  PackLaneConfig,
  LANE_A,
  defaultLaneAConfig,
  PackScheduler,
  EpisodeResult,
  Scorecard
} from '@senars/worlds/pack';
import type {
  FoldId,
  EvaluationFold,
  FoldAggregates,
  EvaluationCertificate
} from '@senars/worlds/scorecard';
import type {
  WorldProfile,
  WorldPackConfig,
  AttentionStrategy
} from '@senars/worlds/world-packs';
import type { MiningLaneConfig } from '@senars/worlds/mining-lane';
import type { SoakConfig } from '@senars/worlds/soak';

const habitatConfigSchema = z.object({
  id: z.string(),
  name: z.string(),
  kind: z.enum(HABITAT_KINDS as [string, ...string[]]),
  seed: z.number(),
  maxSteps: z.number(),
  initialState: z.record(z.unknown()),
  transition: z.string(),
  reward: z.string(),
  termination: z.record(z.unknown()),
  metadata: z.record(z.unknown()).optional()
});

const matchSchema = z.object({
  id: z.string(),
  habitat: habitatConfigSchema,
  agents: z.array(z.object({
    id: z.string(),
    name: z.string(),
    kind: z.string(),
    config: z.record(z.unknown())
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
    mount(app: Hono) {
      const worlds = new Hono();

      worlds.get('/schemas/arena', async (c) => {
        return c.json({
          ArenaId: 'string',
          ArenaAgent: { id: 'string', name: 'string', kind: 'string', config: 'object', habitatStates: 'map', scorecard: 'object' },
          ArenaMatch: { id: 'string', habitat: 'HabitatConfig', agents: 'ArenaAgent[]', type: 'enum', maxEpisodes: 'number', seed: 'number' },
          ArenaTournament: { id: 'string', matches: 'ArenaMatch[]', scoring: 'function', ranking: 'enum' },
          ScoringFunction: 'function(match, results) => Map<string, number>',
          competitiveScoring: 'function'
        });
      });

      worlds.get('/schemas/habitat', async (c) => {
        return c.json({
          HabitatId: 'string',
          HabitatKind: HABITAT_KINDS,
          HabitatConfig: { id: 'HabitatId', name: 'string', kind: 'HabitatKind', seed: 'number', maxSteps: 'number', initialState: 'HabitatState', transition: 'string', reward: 'string', termination: 'TerminationCondition', metadata: 'object' },
          HabitatState: { step: 'number', episode: 'number', entities: 'Map', agent: 'AgentState', env: 'Map', rngState: 'string' },
          EntityState: { type: 'string', position: '{x,y}', properties: 'Map', active: 'boolean' },
          HabitatAction: 'object',
          HabitatStepResult: 'object',
          HabitatRegistry: 'object'
        });
      });

      worlds.get('/schemas/pack', async (c) => {
        return c.json({
          LaneId: 'string',
          PackLaneConfig: 'object',
          LANE_A: 'string',
          defaultLaneAConfig: 'PackLaneConfig',
          PackScheduler: 'object',
          EpisodeResult: 'object',
          Scorecard: 'object'
        });
      });

      worlds.get('/schemas/scorecard', async (c) => {
        return c.json({
          FoldId: 'string',
          EvaluationFold: 'object',
          FoldAggregates: 'object',
          EvaluationCertificate: 'object'
        });
      });

      worlds.get('/schemas/world-packs', async (c) => {
        return c.json({
          WorldProfile: ['world', 'probe', 'curriculum', 'attention'],
          WorldPackConfig: 'object',
          AttentionStrategy: 'object'
        });
      });

      worlds.get('/schemas/mining-lane', async (c) => {
        return c.json({ MiningLaneConfig: 'object' });
      });

      worlds.get('/schemas/soak', async (c) => {
        return c.json({ SoakConfig: 'object' });
      });

      worlds.post('/habitats/validate', async (c) => {
        const config = habitatConfigSchema.parse(await c.req.json());
        return c.json({ valid: true, config });
      });

      worlds.post('/matches/validate', async (c) => {
        const match = matchSchema.parse(await c.req.json());
        return c.json({ valid: true, match });
      });

      worlds.post('/tournaments/validate', async (c) => {
        const tournament = tournamentSchema.parse(await c.req.json());
        return c.json({ valid: true, tournament });
      });

      worlds.post('/scoring/competitive', async (c) => {
        const { match, results } = z.object({ match: matchSchema, results: z.record(z.array(z.unknown())) }).parse(await c.req.json());
        return c.json({ message: 'Scoring function registered', scoring: 'competitive' });
      });

      app.route('/v1/worlds', worlds);
    }
  };
}