import { describe, expect, it } from 'vitest';
import { Hono } from 'hono';
import { createGamesRoutes } from '@senars/server/routes/worlds';
import { tenantManager } from '@senars/server/tenant/TenantManager';
import { createTenantMiddleware } from '@senars/server/tenant/isolation';

describe('Games Routes', () => {
  let app: Hono;

  beforeEach(() => {
    app = new Hono();
    app.use('*', createTenantMiddleware());
    createGamesRoutes().mount(app);
  });

  const headers = { 'Content-Type': 'application/json', 'x-tenant-id': 'default' };

  it('gets arena schema', async () => {
    const res = await app.request('/v1/games/schemas/arena', {
      method: 'GET',
      headers: { 'x-tenant-id': 'default' },
    });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.ArenaId).toBeDefined();
    expect(json.ArenaAgent).toBeDefined();
  });

  it('gets game schema', async () => {
    const res = await app.request('/v1/games/schemas/game', {
      method: 'GET',
      headers: { 'x-tenant-id': 'default' },
    });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(Array.isArray(json.GameKind)).toBe(true);
  });

  it('gets pack schema', async () => {
    const res = await app.request('/v1/games/schemas/pack', {
      method: 'GET',
      headers: { 'x-tenant-id': 'default' },
    });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.LaneId).toBeDefined();
  });

  it('gets scorecard schema', async () => {
    const res = await app.request('/v1/games/schemas/scorecard', {
      method: 'GET',
      headers: { 'x-tenant-id': 'default' },
    });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.FoldId).toBeDefined();
  });

  it('gets game-packs schema', async () => {
    const res = await app.request('/v1/games/schemas/game-packs', {
      method: 'GET',
      headers: { 'x-tenant-id': 'default' },
    });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(Array.isArray(json.GameProfile)).toBe(true);
  });

  it('gets mining-lane schema', async () => {
    const res = await app.request('/v1/games/schemas/mining-lane', {
      method: 'GET',
      headers: { 'x-tenant-id': 'default' },
    });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.MiningLaneConfig).toBeDefined();
  });

  it('gets soak schema', async () => {
    const res = await app.request('/v1/games/schemas/soak', {
      method: 'GET',
      headers: { 'x-tenant-id': 'default' },
    });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.SoakConfig).toBeDefined();
  });

  it('validates game config', async () => {
    const res = await app.request('/v1/games/games/validate', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        id: 'test-game',
        name: 'Test Game',
        kind: 'gridworld',
        seed: 12345,
        maxSteps: 100,
        initialState: {},
        transition: 'default',
        reward: 'default',
        termination: { maxSteps: true },
        metadata: {}
      }),
    });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.valid).toBe(true);
  });

  it('validates match config', async () => {
    const res = await app.request('/v1/games/matches/validate', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        id: 'test-match',
        game: {
          id: 'game-1',
          name: 'Test',
          kind: 'gridworld',
          seed: 123,
          maxSteps: 100,
          initialState: {},
          transition: 'default',
          reward: 'default',
          termination: { maxSteps: true },
          metadata: {}
        },
        agents: [
          { id: 'agent-1', name: 'Agent 1', kind: 'random', config: {} }
        ],
        type: 'competitive',
        maxEpisodes: 10,
        seed: 456
      }),
    });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.valid).toBe(true);
  });

  it('health check returns operational', async () => {
    const health = await (await import('@senars/server/routes/worlds')).createGamesRoutes().healthCheck();
    expect(health.healthy).toBe(true);
    expect(health.name).toBe('games');
  });
});