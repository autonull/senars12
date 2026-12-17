import { Hono } from 'hono';
import { z } from 'zod';
import type { CapabilityRoutes } from '../index';
import {
  GameRegistry,
  createArcadeRegistry,
  createArithmeticGame,
  createBanditGame,
  createCatchGame,
  createGame2048,
  createGridWorldGame,
  createRPSGame,
  createSnakeGame,
  createTetrisGame,
  createTicTacToeGame,
  UnknownGameError,
  type Game,
  type GameSpec
} from '@senars/game';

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

let gameRegistry: GameRegistry | null = null;
const activeGames = new Map<string, Game>();

export function createGameRoutes(): CapabilityRoutes {
  return {
    mount(app: Hono) {
      const game = new Hono();

      game.post('/initialize', async (c) => {
        gameRegistry = createArcadeRegistry();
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