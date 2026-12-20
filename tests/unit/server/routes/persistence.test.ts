import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { Hono } from 'hono';
import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { createPersistenceRoutes } from '@senars/server/routes/persistence';
import { persistenceManager } from '@senars/server/persistence';
import { tenantManager } from '@senars/server/tenant/TenantManager';

const TENANT = `test-persistence-${Date.now()}`;

function tenantDir(): string {
  return join(
    persistenceManager.config.dataDir, 'checkpoints',
    tenantManager.getNamespacePrefix(TENANT).replace(/:/g, '_'),
  );
}

describe('Persistence Routes', () => {
  let app: Hono;

  beforeEach(() => {
    if (!tenantManager.getTenant(TENANT)) {
      tenantManager.createTenant({ id: TENANT, profile: 'agent' });
    }
    app = new Hono();
    app.use('*', async (c, next) => {
      const tenantId = c.req.header('x-tenant-id') ?? TENANT;
      if (!tenantManager.getTenant(tenantId)) return c.json({ error: 'Tenant not found' }, 404);
      c.set('tenant', { tenantId });
      await next();
    });
    createPersistenceRoutes().mount(app);
  });

  afterAll(() => {
    rmSync(tenantDir(), { recursive: true, force: true });
    rmSync(join(persistenceManager.config.dataDir, 'wal', tenantManager.getNamespacePrefix(TENANT).replace(/:/g, '_')), { recursive: true, force: true });
  });

  const headers = { 'Content-Type': 'application/json', 'x-tenant-id': TENANT };

  it('saves and loads state (round-trip)', async () => {
    const saveRes = await app.request('/v1/persistence/state/save', {
      method: 'POST', headers,
      body: JSON.stringify({
        tenantId: TENANT, sessionId: 's1',
        subsystems: { concepts: [{ id: 'c1', term: 'route-cat', truth: { frequency: 0.5, confidence: 0.5 }, source: 'test', createdAt: 1, accessCount: 0, lastAccessed: 1 }] },
      }),
    });
    expect(saveRes.status).toBe(200);
    const saved = await saveRes.json();
    expect(saved.state.version).toBe(2);
    expect(saved.tenantId).toBe(TENANT);

    const loadRes = await app.request('/v1/persistence/state/load', {
      method: 'POST', headers,
      body: JSON.stringify({ tenantId: TENANT, sessionId: 's1' }),
    });
    expect(loadRes.status).toBe(200);
    const loaded = await loadRes.json();
    expect(loaded.state.subsystems.concepts[0].term).toBe('route-cat');
  });

  it('lists checkpoints from the manager namespace dir', async () => {
    const res = await app.request(`/v1/persistence/state/checkpoints?tenantId=${TENANT}&sessionId=s1`);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.checkpoints.length).toBeGreaterThan(0);
    expect(json.checkpoints[0].version).toBe(2);
  });

  it('fetches a checkpoint by version, migrated to current', async () => {
    const res = await app.request(`/v1/persistence/state/checkpoints/2?tenantId=${TENANT}&sessionId=s1`);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.state.version).toBe(2);
    expect(json.state.subsystems.concepts[0].term).toBe('route-cat');
  });

  it('flushes the WAL', async () => {
    const res = await app.request('/v1/persistence/wal/flush', { method: 'POST', headers, body: '{}' });
    expect(res.status).toBe(200);
    expect((await res.json()).success).toBe(true);
  });
});
