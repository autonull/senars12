import { describe, expect, it } from 'vitest';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createServerApp, mountCoreRoutes } from '@senars/server/routes';
import { validateConfig } from '@senars/server/config';

async function freePort(): Promise<number> {
  const s = createServer();
  await new Promise<void>((r) => s.listen(0, '127.0.0.1', r));
  const { port } = s.address() as AddressInfo;
  await new Promise<void>((r) => s.close(() => r()));
  return port;
}

function app() {
  const a = createServerApp(validateConfig({}));
  mountCoreRoutes(a as never);
  return a;
}

describe('capabilities + tenant wiring (I4/H3)', () => {
  it('GET /v1/capabilities returns named health entries, not empty objects', async () => {
    const res = await app().request('/v1/capabilities');
    expect(res.status).toBe(200);
    const body = (await res.json()) as { capabilities: Array<{ name: string; healthy: boolean }> };
    expect(body.capabilities.length).toBeGreaterThan(10);
    for (const c of body.capabilities) {
      expect(typeof c.name).toBe('string');
      expect(c.name.length).toBeGreaterThan(0);
      expect(typeof c.healthy).toBe('boolean');
    }
    expect(body.capabilities.map((c) => c.name)).toContain('kernel');
    expect(body.capabilities.map((c) => c.name)).toContain('studio');
  });

  it('tenant-isolated routes work for the default tenant without manual context', async () => {
    const res = await app().request('/v1/focus/bags');
    expect(res.status).toBe(200);
    const body = (await res.json()) as { bags: unknown[]; tenantId: string };
    expect(Array.isArray(body.bags)).toBe(true);
    expect(body.tenantId).toBe('default');
  });

  it('rejects unknown explicit tenants', async () => {
    const res = await app().request('/v1/focus/bags', { headers: { 'x-tenant-id': 'no-such-tenant' } });
    expect(res.status).toBe(404);
  });

  it('live server (startServer) serves panel endpoints over HTTP, not 500', async () => {
    const { startServer, shutdown } = await import('@senars/server/lifecycle');
    const [port, mcpPort] = await Promise.all([freePort(), freePort()]);
    const ctx = await startServer(validateConfig({ port, mcpPort }));
    try {
      const base = `http://127.0.0.1:${port}`;
      const caps = await fetch(`${base}/v1/capabilities`);
      expect(caps.status).toBe(200);
      expect(((await caps.json()) as { capabilities: unknown[] }).capabilities.length).toBeGreaterThan(10);

      const bags = await fetch(`${base}/v1/focus/bags`);
      expect(bags.status).toBe(200);

      const studio = await fetch(`${base}/studio`, { redirect: 'manual' });
      expect([200, 302]).toContain(studio.status);
    } finally {
      await shutdown(ctx);
    }
  }, 30000);

  it('honours x-tenant-id for an existing tenant', async () => {
    const { tenantManager } = await import('@senars/server/tenant/TenantManager');
    const id = `cap-test-${Date.now()}`;
    if (!tenantManager.getTenant(id)) tenantManager.createTenant({ id, profile: 'agent' });
    try {
      const res = await app().request('/v1/focus/bags', { headers: { 'x-tenant-id': id } });
      expect(res.status).toBe(200);
      expect(((await res.json()) as { tenantId: string }).tenantId).toBe(id);
    } finally {
      tenantManager.deleteTenant(id);
    }
  });
});
