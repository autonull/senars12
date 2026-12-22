import { Hono } from 'hono';
import { z } from 'zod';
import type { CapabilityRoutes, HealthStatus } from '../index';
import { getTenantIsolation } from '../tenant/isolation';

const gameSpecSchema = z.object({
  gameId: z.string(),
  config: z.record(z.string(), z.unknown()).optional()
});

const stepSchema = z.object({
  gameId: z.string(),
  action: z.unknown()
});

const resetSchema = z.object({
  gameId: z.string()
});

interface Game {
  getState(): any;
  step(action: any): any;
  reset(): void;
  healthCheck(): Promise<HealthStatus>;
}

interface GameSpec {
  id: string;
  name: string;
  configSchema: any;
}

interface GameRegistry {
  list(): string[];
  getSpec(id: string): GameSpec;
  create(id: string, config?: any): Game;
}

class UnknownGameError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UnknownGameError';
  }
}

const tenantGameRegistries = new Map<string, GameRegistry>();
const activeGames = new Map<string, Map<string, Game>>();

const builtInGames: Record<string, GameSpec> = {
  arithmetic: { id: 'arithmetic', name: 'Arithmetic', configSchema: {} },
  bandit: { id: 'bandit', name: 'Bandit', configSchema: {} },
  catch: { id: 'catch', name: 'Catch', configSchema: {} },
  game2048: { id: 'game2048', name: '2048', configSchema: {} },
  gridworld: { id: 'gridworld', name: 'GridWorld', configSchema: {} },
  rps: { id: 'rps', name: 'Rock Paper Scissors', configSchema: {} },
  snake: { id: 'snake', name: 'Snake', configSchema: {} },
  tetris: { id: 'tetris', name: 'Tetris', configSchema: {} },
  tictactoe: { id: 'tictactoe', name: 'Tic Tac Toe', configSchema: {} },
};

function createDefaultGame(spec: GameSpec): Game {
  return {
    async healthCheck(): Promise<HealthStatus> {
      return {
        healthy: true,
        name: 'game',
        message: 'Capability operational',
        timestamp: Date.now(),
      };
    },

    getState() { return { spec: spec.id, score: 0, step: 0 }; },
    step(action: any) { return { reward: 0, terminated: false, info: {} }; },
    reset() { }
  };
}

function getGameRegistry(tenantId: string): GameRegistry | null {
  return tenantGameRegistries.get(tenantId) ?? null;
}

function setGameRegistry(tenantId: string, registry: GameRegistry): void {
  tenantGameRegistries.set(tenantId, registry);
}

function getActiveGames(tenantId: string): Map<string, Game> {
  if (!activeGames.has(tenantId)) {
    activeGames.set(tenantId, new Map());
  }
  return activeGames.get(tenantId)!;
}

export function createGameRoutes(): CapabilityRoutes {
  return {
    async healthCheck(): Promise<HealthStatus> {
      return {
        healthy: true,
        name: 'game',
        message: 'Capability operational',
        timestamp: Date.now(),
      };
    },

    mount(app: Hono) {
      const game = new Hono();

      game.post('/initialize', async (c) => {
        const isolation = getTenantIsolation(c);
        const registry: GameRegistry = {
          list() { return Object.keys(builtInGames); },
          getSpec(id: string) { return builtInGames[id] ?? { id, name: id, configSchema: {} }; },
          create(id: string, config?: any) { return createDefaultGame(builtInGames[id] ?? { id, name: id, configSchema: {} }); }
        };
        setGameRegistry(isolation.tenantId, registry);
        return c.json({ status: 'initialized', games: registry.list(), tenantId: isolation.tenantId });
      });

      game.get('/list', async (c) => {
        const isolation = getTenantIsolation(c);
        const registry = getGameRegistry(isolation.tenantId);
        if (!registry) return c.json({ error: 'Games not initialized' }, 400);
        return c.json({ games: registry.list(), tenantId: isolation.tenantId });
      });

      game.get('/specs', async (c) => {
        const isolation = getTenantIsolation(c);
        const registry = getGameRegistry(isolation.tenantId);
        if (!registry) return c.json({ error: 'Games not initialized' }, 400);
        const specs: Record<string, GameSpec> = {};
        for (const id of registry.list()) {
          specs[id] = registry.getSpec(id);
        }
        return c.json({ specs, tenantId: isolation.tenantId });
      });

      game.post('/create', async (c) => {
        const isolation = getTenantIsolation(c);
        const registry = getGameRegistry(isolation.tenantId);
        if (!registry) return c.json({ error: 'Games not initialized' }, 400);
        const { gameId, config } = gameSpecSchema.parse(await c.req.json());
        try {
          const gameInstance = registry.create(gameId, config);
          const id = `${gameId}_${Date.now()}`;
          const games = getActiveGames(isolation.tenantId);
          games.set(id, gameInstance);
          return c.json({ id, gameId, state: gameInstance.getState(), tenantId: isolation.tenantId });
        } catch (error) {
          if (error instanceof UnknownGameError) {
            return c.json({ error: error.message }, 404);
          }
          return c.json({ error: error instanceof Error ? error.message : 'Failed to create game' }, 500);
        }
      });

      game.get('/:id', async (c) => {
        const isolation = getTenantIsolation(c);
        const id = c.req.param('id');
        const games = getActiveGames(isolation.tenantId);
        const gameInstance = games.get(id);
        if (!gameInstance) return c.json({ error: 'Game not found' }, 404);
        return c.json({ id, state: gameInstance.getState(), tenantId: isolation.tenantId });
      });

      game.post('/:id/step', async (c) => {
        const isolation = getTenantIsolation(c);
        const id = c.req.param('id');
        const games = getActiveGames(isolation.tenantId);
        const gameInstance = games.get(id);
        if (!gameInstance) return c.json({ error: 'Game not found' }, 404);
        const { action } = stepSchema.parse(await c.req.json());
        const outcome = gameInstance.step(action);
        return c.json({ outcome, state: gameInstance.getState(), tenantId: isolation.tenantId });
      });

      game.post('/:id/reset', async (c) => {
        const isolation = getTenantIsolation(c);
        const id = c.req.param('id');
        const games = getActiveGames(isolation.tenantId);
        const gameInstance = games.get(id);
        if (!gameInstance) return c.json({ error: 'Game not found' }, 404);
        gameInstance.reset();
        return c.json({ state: gameInstance.getState(), tenantId: isolation.tenantId });
      });

      game.delete('/:id', async (c) => {
        const isolation = getTenantIsolation(c);
        const id = c.req.param('id');
        const games = getActiveGames(isolation.tenantId);
        games.delete(id);
        return c.json({ success: true, tenantId: isolation.tenantId });
      });

      app.route('/v1/env', game);
    }
  };
}