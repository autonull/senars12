import { Hono } from 'hono';
import { z } from 'zod';
import type { CapabilityRoutes } from '../index';

const gameSpecSchema = z.object({
  gameId: z.string(),
  config: z.record(z.unknown()).optional()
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

let gameRegistry: GameRegistry | null = null;
const activeGames = new Map<string, Game>();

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
    getState() { return { spec: spec.id, score: 0, step: 0 }; },
    step(action: any) { return { reward: 0, terminated: false, info: {} }; },
    reset() { }
  };
}

export function createGameRoutes(): CapabilityRoutes {
  return {
    mount(app: Hono) {
      const game = new Hono();

      game.post('/initialize', async (c) => {
        gameRegistry = {
          list() { return Object.keys(builtInGames); },
          getSpec(id: string) { return builtInGames[id] ?? { id, name: id, configSchema: {} }; },
          create(id: string, config?: any) { return createDefaultGame(builtInGames[id] ?? { id, name: id, configSchema: {} }); }
        };
        return c.json({ status: 'initialized', games: gameRegistry.list() });
      });

      game.get('/list', async (c) => {
        if (!gameRegistry) return c.json({ error: 'Games not initialized' }, 400);
        return c.json({ games: gameRegistry.list() });
      });

      game.get('/specs', async (c) => {
        if (!gameRegistry) return c.json({ error: 'Games not initialized' }, 400);
        const specs: Record<string, GameSpec> = {};
        for (const id of gameRegistry.list()) {
          specs[id] = gameRegistry.getSpec(id);
        }
        return c.json({ specs });
      });

      game.post('/create', async (c) => {
        if (!gameRegistry) return c.json({ error: 'Games not initialized' }, 400);
        const { gameId, config } = gameSpecSchema.parse(await c.req.json());
        try {
          const gameInstance = gameRegistry.create(gameId, config);
          const id = `${gameId}_${Date.now()}`;
          activeGames.set(id, gameInstance);
          return c.json({ id, gameId, state: gameInstance.getState() });
        } catch (error) {
          if (error instanceof UnknownGameError) {
            return c.json({ error: error.message }, 404);
          }
          return c.json({ error: error instanceof Error ? error.message : 'Failed to create game' }, 500);
        }
      });

      game.get('/:id', async (c) => {
        const id = c.req.param('id');
        const gameInstance = activeGames.get(id);
        if (!gameInstance) return c.json({ error: 'Game not found' }, 404);
        return c.json({ id, state: gameInstance.getState() });
      });

      game.post('/:id/step', async (c) => {
        const id = c.req.param('id');
        const gameInstance = activeGames.get(id);
        if (!gameInstance) return c.json({ error: 'Game not found' }, 404);
        const { action } = stepSchema.parse(await c.req.json());
        const outcome = gameInstance.step(action);
        return c.json({ outcome, state: gameInstance.getState() });
      });

      game.post('/:id/reset', async (c) => {
        const id = c.req.param('id');
        const gameInstance = activeGames.get(id);
        if (!gameInstance) return c.json({ error: 'Game not found' }, 404);
        gameInstance.reset();
        return c.json({ state: gameInstance.getState() });
      });

      game.delete('/:id', async (c) => {
        const id = c.req.param('id');
        activeGames.delete(id);
        return c.json({ success: true });
      });

      app.route('/v1/env', game);
    }
  };
}