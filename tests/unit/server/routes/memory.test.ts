import { describe, expect, it } from 'vitest';
import { Hono } from 'hono';
import { createMemoryRoutes } from '@senars/server/routes/memory';
import { tenantManager } from '@senars/server/tenant/TenantManager';
import { createTenantMiddleware } from '@senars/server/tenant/isolation';

describe('Memory Routes', () => {
  let app: Hono;

  beforeEach(() => {
    app = new Hono();
    app.use('*', createTenantMiddleware());
    createMemoryRoutes().mount(app);
  });

  const headers = { 'Content-Type': 'application/json', 'x-tenant-id': 'default' };

  it('initializes memory runtime', async () => {
    const res = await app.request('/v1/memory/initialize', {
      method: 'POST',
      headers,
      body: JSON.stringify({ maxEpisodes: 1000, maxConcepts: 5000 }),
    });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.status).toBe('initialized');
  });

  it('queries episodes returns array', async () => {
    await app.request('/v1/memory/initialize', { method: 'POST', headers, body: '{}' });

    const res = await app.request('/v1/memory/episodes', {
      method: 'POST',
      headers,
      body: JSON.stringify({ limit: 10 }),
    });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(Array.isArray(json)).toBe(true);
  });

  it('stores an episode', async () => {
    await app.request('/v1/memory/initialize', { method: 'POST', headers, body: '{}' });

    const res = await app.request('/v1/memory/episodes/store', {
      method: 'POST',
      headers,
      body: JSON.stringify({ events: ['event1', 'event2'], timestamp: Date.now() }),
    });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.id).toBeDefined();
  });

  it('queries concepts returns array', async () => {
    await app.request('/v1/memory/initialize', { method: 'POST', headers, body: '{}' });

    const res = await app.request('/v1/memory/concepts?limit=10', {
      method: 'GET',
      headers,
    });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(Array.isArray(json)).toBe(true);
  });

  it('stores a concept', async () => {
    await app.request('/v1/memory/initialize', { method: 'POST', headers, body: '{}' });

    const res = await app.request('/v1/memory/concepts/store', {
      method: 'POST',
      headers,
      body: JSON.stringify({ term: 'test-concept', truth: { frequency: 0.5, confidence: 0.5 } }),
    });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.id).toBeDefined();
  });

  it('gets memory stats', async () => {
    await app.request('/v1/memory/initialize', { method: 'POST', headers, body: '{}' });

    const res = await app.request('/v1/memory/stats', {
      method: 'GET',
      headers: { 'x-tenant-id': 'default' },
    });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(typeof json.episodes).toBe('number');
    expect(typeof json.concepts).toBe('number');
  });

  it('health check returns operational', async () => {
    const health = await (await import('@senars/server/routes/memory')).createMemoryRoutes().healthCheck();
    expect(health.healthy).toBe(true);
    expect(health.name).toBe('memory');
  });
});