// @vitest-environment node
import { WebSocket } from 'ws';
import { describe, expect, it } from 'vitest';
import { createArcadeService } from '../../src/server/arcade-service';
import { createServerProtocolCatalog } from '../../src/server/protocol-server';
import { PROTOCOL_SPECS } from '../../src/client/core/protocol-defs';
import { startUI } from '../../src/server/index';
import { createAdaptiveBackend } from '../../src/server/backends/adaptive';

const waitFor = async (predicate: () => boolean, timeoutMs = 10_000): Promise<void> => {
  const deadline = Date.now() + timeoutMs;
  while (!predicate()) {
    if (Date.now() > deadline) throw new Error('timed out waiting for condition');
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
};

const connect = async (port: number) => {
  const ws = new WebSocket(`ws://localhost:${port}`);
  const frames: Record<string, any>[] = [];
  ws.on('message', (raw) => frames.push(JSON.parse(raw.toString())));
  await new Promise<void>((resolve, reject) => {
    ws.once('open', () => resolve());
    ws.once('error', reject);
  });
  return { ws, frames };
};

describe('P3 arcade service', () => {
  const service = createArcadeService();

  it('lists deterministic games and honest arm availability', () => {
    const catalog = service.catalog();
    const names = catalog.games.map((game) => game.name);
    expect(names).toContain('snake');
    expect(names).toContain('tictactoe');
    expect(names).toContain('gridworld');
    expect(names).toContain('conversation');
    expect(names).toContain('metagame');
    for (const game of catalog.games) {
      expect(game.description).toBeTruthy();
      expect(game.actionLegend).toBeTruthy();
      expect(typeof game.heuristic).toBe('boolean');
    }
    const arms = Object.fromEntries(catalog.arms.map((arm) => [arm.id, arm]));
    expect(arms.random?.available).toBe(true);
    expect(arms.heuristic?.available).toBe(true);
    expect(arms.heuristic?.supportedGames).toContain('snake');
    expect(arms.nal?.available).toBe(true);
    expect(arms.manifold?.available).toBe(false);
    expect(arms.manifold?.reason).toBeTruthy();
    expect(arms.lm?.available).toBe(false);
    expect(arms.lm?.reason).toBeTruthy();
  });

  it('runs deterministic seeded episodes with boards and scorecard', async () => {
    const request = {
      type: 'arcade.run' as const,
      id: 'a1',
      game: 'snake',
      arm: 'random' as const,
      seed: 11,
      episodes: 2,
      maxSteps: 25,
    };
    const first = await service.run(request);
    const second = await service.run({ ...request, id: 'a2' });
    expect(first.ok).toBe(true);
    expect(first.id).toBe('a1');
    expect(first.episodes).toHaveLength(2);
    expect(first.episodes[0]?.frames.length).toBeGreaterThan(1);
    expect(first.episodes[0]?.frames[0]?.board).toBeTruthy();
    expect(first.scorecard?.episodes).toBe(2);
    expect(first.scorecard?.meanSteps).toBeGreaterThan(0);
    expect(first.cognitive).toBeUndefined();
    expect(second.episodes).toEqual(first.episodes);
    expect(second.scorecard).toEqual(first.scorecard);
  });

  it('runs conversation and metagame episodes deterministically without a live NAR runtime', async () => {
    for (const game of ['conversation', 'metagame'] as const) {
      const request = {
        type: 'arcade.run' as const,
        game,
        arm: 'random' as const,
        seed: 5,
        episodes: 1,
        maxSteps: 6,
      };
      const first = await service.run(request);
      const second = await service.run({ ...request, seed: 5 });
      expect(first.ok, game).toBe(true);
      expect(first.episodes[0]?.steps, game).toBe(6);
      expect(first.episodes[0]?.frames.length, game).toBeGreaterThan(1);
      expect(first.episodes[0]?.frames[0]?.board, game).toBeTruthy();
      expect(second.episodes, game).toEqual(first.episodes);
    }
    const cognitive = await service.run({
      type: 'arcade.run',
      game: 'conversation',
      arm: 'nal',
      seed: 5,
      episodes: 1,
      maxSteps: 4,
    });
    expect(cognitive.ok).toBe(true);
    expect(cognitive.cognitive?.mode).toBe('nal');
    expect(cognitive.episodes[0]?.steps).toBe(4);
  });

  it('runs heuristic baselines and reports unsupported games honestly', async () => {
    const tic = await service.run({
      type: 'arcade.run',
      game: 'tictactoe',
      arm: 'heuristic',
      seed: 3,
      episodes: 1,
      maxSteps: 20,
    });
    expect(tic.ok).toBe(true);
    expect(tic.episodes[0]?.steps).toBeGreaterThan(0);
    expect(tic.episodes[0]?.frames.length).toBeGreaterThan(1);

    const bandit = await service.run({
      type: 'arcade.run',
      game: 'bandit',
      arm: 'heuristic',
      seed: 3,
    });
    expect(bandit.ok).toBe(false);
    expect(bandit.error?.code).toBe('arm_unavailable');
    expect(bandit.error?.remedy).toContain('snake');

    const unknown = await service.run({
      type: 'arcade.run',
      game: 'not-a-game',
      arm: 'random',
    });
    expect(unknown.ok).toBe(false);
    expect(unknown.error?.code).toBe('unknown_game');

    const unavailableArm = await service.run({
      type: 'arcade.run',
      game: 'snake',
      arm: 'lm',
    });
    expect(unavailableArm.ok).toBe(false);
    expect(unavailableArm.error?.code).toBe('arm_unavailable');
  });

  it('explains cognitive NAL mode with reasoner-only proposals and advisories', async () => {
    const result = await service.run({
      type: 'arcade.run',
      game: 'bandit',
      arm: 'nal',
      seed: 7,
      episodes: 1,
      maxSteps: 80,
    });
    expect(result.ok).toBe(true);
    expect(result.cognitive?.mode).toBe('nal');
    expect(result.cognitive?.reasonerOnly).toBe(true);
    expect(result.cognitive?.panel.length).toBeGreaterThan(0);
    expect(result.cognitive?.actionProposals.length).toBeGreaterThan(0);
    expect(result.cognitive?.vetoStats.totalVetos).toBeGreaterThanOrEqual(0);
    for (const justification of result.cognitive?.vetoJustifications ?? []) {
      expect(justification.derivationId).toBeTruthy();
      expect(justification.goalTerm).toBeTruthy();
      expect(justification.ruleId).toBeTruthy();
      expect(justification.truth?.confidence).toBeGreaterThan(0);
    }
  });

  it('registers arcade frames with directions and server handlers', () => {
    const catalog = createServerProtocolCatalog();
    for (const id of ['arcade.catalog', 'arcade.run'] as const) {
      expect(PROTOCOL_SPECS[id]?.direction).toBe('toServer');
      expect(catalog.get(id)?.handleServer, id).toBeTypeOf('function');
    }
    for (const id of ['arcade.catalogListed', 'arcade.result'] as const) {
      expect(PROTOCOL_SPECS[id]?.direction).toBe('toClient');
    }
  });

  it('serves arcade.* over the real websocket', async () => {
    const server = await startUI(undefined, {
      port: 0,
      backends: [createAdaptiveBackend()],
      activeBackendId: 'adaptive',
    });
    try {
      const { ws, frames } = await connect(server.address().port);
      ws.send(JSON.stringify({ type: 'arcade.catalog' }));
      ws.send(
        JSON.stringify({
          type: 'arcade.run',
          id: 'ws-1',
          game: 'gridworld',
          arm: 'random',
          seed: 5,
          maxSteps: 10,
        })
      );
      await waitFor(
        () =>
          frames.some((frame) => frame.type === 'arcade.catalogListed') &&
          frames.some((frame) => frame.type === 'arcade.result')
      );
      const listed = frames.find((frame) => frame.type === 'arcade.catalogListed');
      expect(listed?.games.length).toBeGreaterThan(5);
      expect(listed?.arms.some((arm: any) => arm.id === 'manifold' && arm.available === false)).toBe(true);
      const result = frames.find((frame) => frame.type === 'arcade.result' && frame.id === 'ws-1');
      expect(result?.ok).toBe(true);
      expect(result?.game).toBe('gridworld');
      expect(result?.episodes[0]?.frames[0]?.board).toContain('S');
      ws.close();
    } finally {
      await server.close();
    }
  });
});
