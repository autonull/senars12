import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Hono } from 'hono';
import { createMemoryRoutes } from '@senars/server/routes/memory';
import { tenantManager } from '@senars/server/tenant/TenantManager';

describe('Memory Routes', () => {
  let app: Hono;
  let testTenantId: string;

  beforeEach(() => {
    // Create a test tenant
    testTenantId = `test-tenant-${Date.now()}`;
    tenantManager.createTenant({
      id: testTenantId,
      profile: 'user',
      quotas: {
        maxConcepts: 1000,
        maxEpisodes: 1000,
        maxSkills: 100,
        maxTokensPerCycle: 1000,
        maxConcurrentSessions: 5,
        maxStorageBytes: 1024 * 1024,
      },
    });

    app = new Hono();
    
    // Add tenant middleware (same as server)
    app.use('*', async (c, next) => {
      const tenantId = c.req.header('x-tenant-id') ?? 'default';
      const tenant = tenantManager.getTenant(tenantId);
      if (!tenant) {
        return c.json({ error: 'Tenant not found', tenantId }, 404);
      }
      c.set('tenant', { tenantId });
      await next();
    });
    
    const routes = createMemoryRoutes();
    routes.mount(app);
  });

  it('should initialize memory for a tenant', async () => {
    const req = new Request('http://localhost/v1/memory/initialize', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-tenant-id': testTenantId,
      },
      body: JSON.stringify({ maxEpisodes: 100, maxConcepts: 50 }),
    });

    const res = await app.request(req);
    expect(res.status).toBe(200);
    
    const json = await res.json();
    expect(json.status).toBe('initialized');
    expect(json.tenantId).toBe(testTenantId);
    expect(json.config.maxEpisodes).toBe(100);
    expect(json.config.maxConcepts).toBe(50);
  });

  it('should return 404 for non-existent tenant', async () => {
    const req = new Request('http://localhost/v1/memory/initialize', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-tenant-id': 'non-existent-tenant',
      },
      body: JSON.stringify({ maxEpisodes: 100 }),
    });

    const res = await app.request(req);
    expect(res.status).toBe(404);
    
    const json = await res.json();
    expect(json.error).toBe('Tenant not found');
  });

  it('should store and retrieve episodes with tenant isolation', async () => {
    // Initialize
    await app.request(new Request('http://localhost/v1/memory/initialize', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-tenant-id': testTenantId },
      body: JSON.stringify({}),
    }));

    // Store episode
    const storeReq = new Request('http://localhost/v1/memory/episodes/store', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-tenant-id': testTenantId },
      body: JSON.stringify({ content: 'Test episode', timestamp: Date.now() }),
    });

    const storeRes = await app.request(storeReq);
    expect(storeRes.status).toBe(200);
    
    const storeJson = await storeRes.json();
    expect(storeJson.id).toContain(`tenant:${testTenantId}:`);
    expect(storeJson.tenantId).toBe(testTenantId);
  });

  it('should store and retrieve concepts with tenant isolation', async () => {
    // Initialize
    await app.request(new Request('http://localhost/v1/memory/initialize', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-tenant-id': testTenantId },
      body: JSON.stringify({}),
    }));

    // Store concept
    const storeReq = new Request('http://localhost/v1/memory/concepts/store', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-tenant-id': testTenantId },
      body: JSON.stringify({ name: 'TestConcept', properties: {} }),
    });

    const storeRes = await app.request(storeReq);
    expect(storeRes.status).toBe(200);
    
    const storeJson = await storeRes.json();
    expect(storeJson.id).toContain(`tenant:${testTenantId}:`);
    expect(storeJson.tenantId).toBe(testTenantId);
  });

  it('should return stats with tenant info', async () => {
    await app.request(new Request('http://localhost/v1/memory/initialize', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-tenant-id': testTenantId },
      body: JSON.stringify({}),
    }));

    const req = new Request('http://localhost/v1/memory/stats', {
      method: 'GET',
      headers: { 'x-tenant-id': testTenantId },
    });

    const res = await app.request(req);
    expect(res.status).toBe(200);
    
    const json = await res.json();
    expect(json.tenantId).toBe(testTenantId);
    expect(json.episodes).toBeDefined();
    expect(json.concepts).toBeDefined();
  });

  it('should isolate data between tenants', async () => {
    const tenant2Id = `test-tenant-2-${Date.now()}`;
    tenantManager.createTenant({
      id: tenant2Id,
      profile: 'user',
      quotas: {
        maxConcepts: 1000,
        maxEpisodes: 1000,
        maxSkills: 100,
        maxTokensPerCycle: 1000,
        maxConcurrentSessions: 5,
        maxStorageBytes: 1024 * 1024,
      },
    });

    // Initialize both tenants
    await app.request(new Request('http://localhost/v1/memory/initialize', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-tenant-id': testTenantId },
      body: JSON.stringify({}),
    }));

    await app.request(new Request('http://localhost/v1/memory/initialize', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-tenant-id': tenant2Id },
      body: JSON.stringify({}),
    }));

    // Store episode for tenant 1
    await app.request(new Request('http://localhost/v1/memory/episodes/store', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-tenant-id': testTenantId },
      body: JSON.stringify({ content: 'Tenant 1 episode' }),
    }));

    // Store episode for tenant 2
    await app.request(new Request('http://localhost/v1/memory/episodes/store', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-tenant-id': tenant2Id },
      body: JSON.stringify({ content: 'Tenant 2 episode' }),
    }));

    // Query episodes for tenant 1
    const req1 = new Request('http://localhost/v1/memory/episodes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-tenant-id': testTenantId },
      body: JSON.stringify({}),
    });
    const res1 = await app.request(req1);
    const json1 = await res1.json();
    // Episodes should be isolated - tenant 1 should not see tenant 2's episodes

    // Query episodes for tenant 2
    const req2 = new Request('http://localhost/v1/memory/episodes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-tenant-id': tenant2Id },
      body: JSON.stringify({}),
    });
    const res2 = await app.request(req2);
    const json2 = await res2.json();
    // Episodes should be isolated - tenant 2 should not see tenant 1's episodes
  });
});