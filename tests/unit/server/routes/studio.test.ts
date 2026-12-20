import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Hono } from 'hono';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import WebSocket from 'ws';
import { createStudioRoutes } from '@senars/server/routes/studio';
import { createWebSocketServer, mountWebSocketRoutes } from '@senars/server/routes';
import { tenantManager } from '@senars/server/tenant/TenantManager';

let distDir: string;
let app: Hono;

beforeAll(() => {
  distDir = mkdtempSync(join(tmpdir(), 'senars-studio-'));
  mkdirSync(join(distDir, 'apps', 'studio'), { recursive: true });
  mkdirSync(join(distDir, 'assets', 'js'), { recursive: true });
  writeFileSync(join(distDir, 'apps', 'studio', 'index.html'), '<html>studio</html>');
  writeFileSync(join(distDir, 'index.html'), '<html>root</html>');
  writeFileSync(join(distDir, 'assets', 'js', 'app.js'), 'console.log(1)');
  writeFileSync(join(distDir, 'secret.txt'), 'secret');

  app = new Hono();
  createStudioRoutes(distDir).mount(app);
});

afterAll(() => {
  rmSync(distDir, { recursive: true, force: true });
});

describe('Studio static routes', () => {
  it('redirects /studio to the app entry', async () => {
    const res = await app.request('/studio');
    expect([301, 302, 307, 308]).toContain(res.status);
    expect(res.headers.get('location')).toContain('/apps/studio');
  });

  it('serves the entry page at /apps/studio/', async () => {
    const res = await app.request('/apps/studio/');
    expect(res.status).toBe(200);
    expect(await res.text()).toContain('studio');
    expect(res.headers.get('content-type')).toContain('text/html');
  });

  it('serves built assets with correct content type', async () => {
    const res = await app.request('/assets/js/app.js');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('javascript');
    expect(await res.text()).toContain('console.log');
  });

  it('serves assets under the /studio prefix too', async () => {
    const res = await app.request('/studio/assets/js/app.js');
    expect(res.status).toBe(200);
    expect(await res.text()).toContain('console.log');
  });

  it('falls back to the entry for extensionless app routes (SPA)', async () => {
    const res = await app.request('/apps/studio/some/deep/route');
    expect(res.status).toBe(200);
    expect(await res.text()).toContain('studio');
  });

  it('does not escape the dist root', async () => {
    const res = await app.request('/studio/../secret.txt');
    expect(res.status).toBe(404);
  });

  it('404s unknown files', async () => {
    const res = await app.request('/assets/js/missing.js');
    expect(res.status).toBe(404);
  });

  it('healthCheck reflects build presence', async () => {
    const health = await createStudioRoutes(distDir).healthCheck!();
    expect(health.healthy).toBe(true);
    const missing = await createStudioRoutes(join(distDir, 'nope')).healthCheck!();
    expect(missing.healthy).toBe(false);
  });
});

describe('WebSocket path alias', () => {
  it('accepts upgrades on both /v1/ws and /ws, rejects others', async () => {
    if (!tenantManager.getTenant('default')) {
      tenantManager.createTenant({ id: 'default', profile: 'agent' });
    }
    const httpServer = createServer((_req, res) => { res.writeHead(404); res.end(); });
    const wss = createWebSocketServer(httpServer);
    mountWebSocketRoutes(wss);
    await new Promise<void>((resolve) => httpServer.listen(0, resolve));
    const { port } = httpServer.address() as AddressInfo;

    const connect = (path: string) => new Promise<boolean>((resolve) => {
      const ws = new WebSocket(`ws://127.0.0.1:${port}${path}?tenant=default`);
      const timer = setTimeout(() => { ws.terminate(); resolve(false); }, 3000);
      ws.on('open', () => { clearTimeout(timer); ws.close(); resolve(true); });
      ws.on('error', () => { clearTimeout(timer); resolve(false); });
    });

    try {
      // 'default' tenant exists in the tenantManager singleton from server imports.
      expect(await connect('/v1/ws')).toBe(true);
      expect(await connect('/ws')).toBe(true);
      expect(await connect('/other')).toBe(false);
    } finally {
      wss.close();
      httpServer.close();
    }
  });
});
