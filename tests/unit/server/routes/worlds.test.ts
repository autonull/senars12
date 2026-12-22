import { describe, expect, it } from 'vitest';
import { Hono } from 'hono';
import { createWorldsRoutes } from '@senars/server/routes/worlds';
import { tenantManager } from '@senars/server/tenant/TenantManager';
import { createTenantMiddleware } from '@senars/server/tenant/isolation';

describe('Worlds Routes', () => {
  let app: Hono;

  beforeEach(() => {
    app = new Hono();
    app.use('*', createTenantMiddleware());
    createWorldsRoutes().mount(app);
  });

  const headers = { 'Content-Type': 'application/json', 'x-tenant-id': 'default' };

  it('gets arena schema', async () => {
    const res = await app.request('/v1/worlds/schemas/arena', {
      method: 'GET',
      headers: { 'x-tenant-id': 'default' },
    });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.ArenaId).toBeDefined();
    expect(json.ArenaAgent).toBeDefined();
  });

  it('gets habitat schema', async () => {
    const res = await app.request('/v1/worlds/schemas/habitat', {
      method: 'GET',
      headers: { 'x-tenant-id': 'default' },
    });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(Array.isArray(json.HabitatKind)).toBe(true);
  });

  it('gets pack schema', async () => {
    const res = await app.request('/v1/worlds/schemas/pack', {
      method: 'GET',
      headers: { 'x-tenant-id': 'default' },
    });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.LaneId).toBeDefined();
  });

  it('gets scorecard schema', async () => {
    const res = await app.request('/v1/worlds/schemas/scorecard', {
      method: 'GET',
      headers: { 'x-tenant-id': 'default' },
    });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.FoldId).toBeDefined();
  });

  it('gets world-packs schema', async () => {
    const res = await app.request('/v1/worlds/schemas/world-packs', {
      method: 'GET',
      headers: { 'x-tenant-id': 'default' },
    });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(Array.isArray(json.WorldProfile)).toBe(true);
  });

  it('gets mining-lane schema', async () => {
    const res = await app.request('/v1/worlds/schemas/mining-lane', {
      method: 'GET',
      headers: { 'x-tenant-id': 'default' },
    });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.MiningLaneConfig).toBeDefined();
  });

  it('gets soak schema', async () => {
    const res = await app.request('/v1/worlds/schemas/soak', {
      method: 'GET',
      headers: { 'x-tenant-id': 'default' },
    });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.SoakConfig).toBeDefined();
  });

  it('validates habitat config', async () => {
    const res = await app.request('/v1/worlds/habitats/validate', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        id: 'test-habitat',
        name: 'Test Habitat',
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
    const res = await app.request('/v1/worlds/matches/validate', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        id: 'test-match',
        habitat: {
          id: 'habitat-1',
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
    const health = await (await import('@senars/server/routes/worlds')).createWorldsRoutes().healthCheck();
    expect(health.healthy).toBe(true);
    expect(health.name).toBe('worlds');
  });
});