import { describe, expect, it } from 'vitest';
import { Hono } from 'hono';
import { createNARRoutes } from '@senars/server/routes/nar';
import { tenantManager } from '@senars/server/tenant/TenantManager';
import { createTenantMiddleware } from '@senars/server/tenant/isolation';

describe('NAR Routes', () => {
  let app: Hono;

  beforeEach(() => {
    app = new Hono();
    app.use('*', createTenantMiddleware());
    createNARRoutes().mount(app);
  });

  const headers = { 'Content-Type': 'application/json', 'x-tenant-id': 'default' };

  it('initializes NAR runtime', async () => {
    const res = await app.request('/v1/nar/initialize', {
      method: 'POST',
      headers,
      body: JSON.stringify({ profile: 'device', maxConcepts: 10000 }),
    });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.status).toBe('initialized');
    expect(json.tenantId).toBe('default');
  });

  it('executes NAR cycle', async () => {
    await app.request('/v1/nar/initialize', { method: 'POST', headers, body: '{}' });

    const res = await app.request('/v1/nar/cycle', {
      method: 'POST',
      headers,
      body: JSON.stringify({ input: 'test input', budget: 50 }),
    });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.input).toBe('test input');
    expect(json.cycles).toBe(1);
    expect(Array.isArray(json.derivations)).toBe(true);
    expect(Array.isArray(json.beliefs)).toBe(true);
  });

  it('gets NAR state', async () => {
    await app.request('/v1/nar/initialize', { method: 'POST', headers, body: '{}' });

    const res = await app.request('/v1/nar/state', {
      method: 'GET',
      headers: { 'x-tenant-id': 'default' },
    });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.concepts).toBe(0);
    expect(json.beliefs).toBe(0);
    expect(json.skills).toBe(0);
  });

  it('queries concepts', async () => {
    await app.request('/v1/nar/initialize', { method: 'POST', headers, body: '{}' });

    const res = await app.request('/v1/nar/concepts', {
      method: 'POST',
      headers,
      body: JSON.stringify({ query: 'test', limit: 10 }),
    });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(Array.isArray(json)).toBe(true);
  });

  it('queries beliefs', async () => {
    await app.request('/v1/nar/initialize', { method: 'POST', headers, body: '{}' });

    const res = await app.request('/v1/nar/beliefs', {
      method: 'POST',
      headers,
      body: JSON.stringify({ query: 'test', limit: 10 }),
    });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(Array.isArray(json)).toBe(true);
  });

  it('queries skills', async () => {
    await app.request('/v1/nar/initialize', { method: 'POST', headers, body: '{}' });

    const res = await app.request('/v1/nar/skills', {
      method: 'POST',
      headers,
      body: JSON.stringify({ query: 'test', limit: 10 }),
    });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(Array.isArray(json)).toBe(true);
  });

  it('health check returns operational', async () => {
    const health = await (await import('@senars/server/routes/nar')).createNARRoutes().healthCheck();
    expect(health.healthy).toBe(true);
    expect(health.name).toBe('nar');
  });
});