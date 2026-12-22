import { describe, expect, it } from 'vitest';
import { Hono } from 'hono';
import { createKernelRoutes } from '@senars/server/routes/kernel';
import { tenantManager } from '@senars/server/tenant/TenantManager';
import { createTenantMiddleware } from '@senars/server/tenant/isolation';

describe('Kernel Routes', () => {
  let app: Hono;

  beforeEach(() => {
    app = new Hono();
    app.use('*', createTenantMiddleware());
    createKernelRoutes().mount(app);
  });

  const headers = { 'Content-Type': 'application/json', 'x-tenant-id': 'default' };

  it('initializes kernel runtime', async () => {
    const res = await app.request('/v1/kernel/initialize', {
      method: 'POST',
      headers,
      body: JSON.stringify({ maxCycles: 10, budget: 100 }),
    });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.status).toBe('initialized');
    expect(json.tenantId).toBe('default');
    expect(json.config.maxCycles).toBe(10);
  });

  it('executes kernel step', async () => {
    await app.request('/v1/kernel/initialize', { method: 'POST', headers, body: '{}' });

    const res = await app.request('/v1/kernel/step', {
      method: 'POST',
      headers,
      body: JSON.stringify({ input: 'test input', budget: 50 }),
    });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.input).toBe('test input');
    expect(json.cycles).toBe(1);
    expect(Array.isArray(json.derivations)).toBe(true);
  });

  it('gets budget status', async () => {
    await app.request('/v1/kernel/initialize', {
      method: 'POST',
      headers,
      body: JSON.stringify({ budget: 200 }),
    });

    const res = await app.request('/v1/kernel/budget', {
      method: 'GET',
      headers: { 'x-tenant-id': 'default' },
    });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.used).toBe(0);
    expect(json.total).toBe(200);
  });

  it('gets admission status', async () => {
    await app.request('/v1/kernel/initialize', { method: 'POST', headers, body: '{}' });

    const res = await app.request('/v1/kernel/admission', {
      method: 'GET',
      headers: { 'x-tenant-id': 'default' },
    });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.admitted).toBe(0);
    expect(json.rejected).toBe(0);
  });

  it('admits a concept', async () => {
    await app.request('/v1/kernel/initialize', { method: 'POST', headers, body: '{}' });

    const res = await app.request('/v1/kernel/admit', {
      method: 'POST',
      headers,
      body: JSON.stringify({ concept: { term: 'test-concept' }, source: 'test' }),
    });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.admitted).toBe(true);
    expect(json.concept.term).toBe('test-concept');
  });

  it('health check returns runtime count', async () => {
    const health = await (await import('@senars/server/routes/kernel')).createKernelRoutes().healthCheck();
    expect(health.healthy).toBe(true);
    expect(health.name).toBe('kernel');
  });
});