import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { Hono } from 'hono';
import { TenantManager, tenantManager } from '@senars/server/tenant/TenantManager';
import { getTenantIsolation, createTenantIsolationMiddleware, getIsolatedKey, getIsolatedKeys } from '@senars/server/tenant/isolation';

describe('Tenant Isolation', () => {
  let app: Hono;
  let testTenantId: string;

  beforeEach(() => {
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
    
    // Add tenant middleware
    app.use('*', async (c, next) => {
      const tenantId = c.req.header('x-tenant-id') ?? 'default';
      const tenant = tenantManager.getTenant(tenantId);
      if (!tenant) {
        return c.json({ error: 'Tenant not found' }, 404);
      }
      c.set('tenant', { tenantId });
      await next();
    });
    
    // Add isolation middleware
    app.use('*', createTenantIsolationMiddleware());
    
    // Test route
    app.get('/test', (c) => {
      const isolation = getTenantIsolation(c);
      return c.json({
        tenantId: isolation.tenantId,
        prefix: isolation.namespacePrefix,
        conceptKey: isolation.isolateKey('concept:test'),
        episodeKey: isolation.isolateKey('episode:test'),
      });
    });
  });

  afterEach(() => {
    tenantManager.deleteTenant(testTenantId);
  });

  it('should provide tenant isolation helpers', async () => {
    const req = new Request('http://localhost/test', {
      headers: { 'x-tenant-id': testTenantId },
    });
    
    const res = await app.request(req);
    expect(res.status).toBe(200);
    
    const json = await res.json();
    expect(json.tenantId).toBe(testTenantId);
    expect(json.prefix).toBe(`tenant:${testTenantId}:`);
    expect(json.conceptKey).toBe(`tenant:${testTenantId}:concept:test`);
    expect(json.episodeKey).toBe(`tenant:${testTenantId}:episode:test`);
  });

  it('should return 404 for non-existent tenant', async () => {
    const req = new Request('http://localhost/test', {
      headers: { 'x-tenant-id': 'non-existent' },
    });
    
    const res = await app.request(req);
    expect(res.status).toBe(404);
  });

  it('should isolate keys correctly', async () => {
    const isolation = getTenantIsolation({ 
      get: (key: string) => key === 'tenant' ? { tenantId: testTenantId } : undefined 
    } as any);

    expect(isolation.isolateKey('concept:my-concept')).toBe(`tenant:${testTenantId}:concept:my-concept`);
    expect(isolation.isolateKey('episode:my-episode')).toBe(`tenant:${testTenantId}:episode:my-episode`);
    expect(isolation.isolateKey('skill:my-skill')).toBe(`tenant:${testTenantId}:skill:my-skill`);
  });

  it('should isolate multiple keys', async () => {
    const isolation = getTenantIsolation({ 
      get: (key: string) => key === 'tenant' ? { tenantId: testTenantId } : undefined 
    } as any);

    const keys = ['concept:a', 'concept:b', 'episode:x'];
    const isolated = isolation.isolateKeys(keys);
    
    expect(isolated).toEqual([
      `tenant:${testTenantId}:concept:a`,
      `tenant:${testTenantId}:concept:b`,
      `tenant:${testTenantId}:episode:x`,
    ]);
  });

  it('should check quotas', async () => {
    // Reset tenant stats for this test
    const tenant = tenantManager.getTenant(testTenantId);
    if (tenant) {
      tenant.stats.concepts = 0;
      tenant.stats.episodes = 0;
      tenant.stats.skills = 0;
      tenant.stats.storageBytes = 0;
      tenant.stats.activeSessions = 0;
    }
    
    const isolation = getTenantIsolation({ 
      get: (key: string) => key === 'tenant' ? { tenantId: testTenantId } : undefined 
    } as any);

    // Debug: check current stats
    const currentTenant = tenantManager.getTenant(testTenantId);
    console.log('Tenant stats before check:', currentTenant?.stats);
    console.log('Tenant quotas:', currentTenant?.config.quotas);
    
    // Should allow within quota
    expect(isolation.checkQuota('maxConcepts', 10)).toBe(true);
    expect(isolation.checkQuota('maxEpisodes', 100)).toBe(true);
    
    // Should deny over quota
    expect(isolation.checkQuota('maxConcepts', 2000)).toBe(false);
  });

  it('should record usage', async () => {
    const isolation = getTenantIsolation({ 
      get: (key: string) => key === 'tenant' ? { tenantId: testTenantId } : undefined 
    } as any);

    isolation.recordUsage({ concepts: 5, episodes: 3 });
    
    const tenant = tenantManager.getTenant(testTenantId);
    expect(tenant?.stats.concepts).toBe(5);
    expect(tenant?.stats.episodes).toBe(3);
  });

  it('should provide helper functions', async () => {
    const mockContext = { 
      get: (key: string) => key === 'tenant' ? { tenantId: testTenantId } : undefined 
    } as any;

    expect(getIsolatedKey(mockContext, 'concept', 'test')).toBe(`tenant:${testTenantId}:concept:test`);
    expect(getIsolatedKey(mockContext, 'episode', 'test')).toBe(`tenant:${testTenantId}:episode:test`);
    
    const keys = getIsolatedKeys(mockContext, 'concept', ['a', 'b', 'c']);
    expect(keys).toEqual([
      `tenant:${testTenantId}:concept:a`,
      `tenant:${testTenantId}:concept:b`,
      `tenant:${testTenantId}:concept:c`,
    ]);
  });
});

describe('two-tenant parallel isolation', () => {
  const tenants = new TenantManager();
  const quotas = {
    maxConcepts: 10,
    maxEpisodes: 10,
    maxSkills: 10,
    maxTokensPerCycle: 100,
    maxConcurrentSessions: 2,
    maxStorageBytes: 1024,
  };

  const [a, b] = ['tenant-a', 'tenant-b'].map((id) => {
    tenants.createTenant({ id, profile: 'user', quotas });
    return tenants.getContext(id)!;
  });

  it('never collides on isolated keys across tenants', () => {
    const sharedKeys = ['concepts', 'episodes', 'session-42'];
    const keysA = tenants.isolateKeys('tenant-a', sharedKeys);
    const keysB = tenants.isolateKeys('tenant-b', sharedKeys);

    expect(new Set(keysA).size).toBe(keysA.length);
    expect(keysA.every((k) => k.startsWith('tenant:tenant-a:'))).toBe(true);
    expect(keysB.every((k) => k.startsWith('tenant:tenant-b:'))).toBe(true);
    expect(keysA.filter((k) => keysB.includes(k))).toHaveLength(0);
  });

  it('tracks usage independently with zero cross-leak', () => {
    tenants.recordUsage('tenant-a', { concepts: 4, episodes: 2 });
    tenants.recordUsage('tenant-b', { concepts: 1 });

    const [statsA, statsB] = ['tenant-a', 'tenant-b'].map((id) => tenants.getTenant(id)!.stats);
    expect(statsA.concepts).toBe(4);
    expect(statsA.episodes).toBe(2);
    expect(statsB.concepts).toBe(1);
    expect(statsB.episodes).toBe(0);
  });

  it('enforces quotas per tenant without affecting the other', () => {
    tenants.recordUsage('tenant-a', { concepts: 10 });

    expect(tenants.checkQuota('tenant-a', 'maxConcepts', 1)).toBe(false);
    expect(tenants.checkQuota('tenant-b', 'maxConcepts', 1)).toBe(true);
  });

  it('carries per-tenant context into isolation', () => {
    expect(a.tenantId).toBe('tenant-a');
    expect(b.namespacePrefix).toBe('tenant:tenant-b:');
    expect(a.namespacePrefix).not.toBe(b.namespacePrefix);
  });
});