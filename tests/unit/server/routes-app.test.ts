import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Server as HttpServer } from 'node:http';
import { WebSocket } from 'ws';
import {
  broadcastCognitiveEvents,
  broadcastToTenant,
  checkAllCapabilitiesHealth,
  createApp,
  createServerApp,
  createWebSocketServer,
  mountCoreRoutes,
  mountWebSocketRoutes,
  wsClients,
  type WSClient,
} from '@senars/server/routes';
import { tenantManager } from '@senars/server/tenant/TenantManager';
import type { ServerConfig } from '@senars/server/index';

const config: ServerConfig = {
  port: 0,
  host: 'localhost',
  otel: { enabled: false, endpoint: '' },
};

describe('server routes app factory', () => {
  it('createApp builds a Hono app with middleware', () => {
    const app = createApp(config);
    expect(typeof app.request).toBe('function');
  });

  it('createServerApp mirrors createApp', () => {
    expect(typeof createServerApp(config).request).toBe('function');
  });

  it('mountCoreRoutes serves capabilities health over all routes', async () => {
    const app = createServerApp(config);
    mountCoreRoutes(app);
    const res = await app.request('/v1/capabilities');
    expect(res.status).toBe(200);
    const body = (await res.json()) as { capabilities: Array<{ healthy: boolean }> };
    expect(Array.isArray(body.capabilities)).toBe(true);
    expect(body.capabilities.length).toBeGreaterThan(0);
  });

  it('checkAllCapabilitiesHealth returns a health entry per capability', async () => {
    const health = await checkAllCapabilitiesHealth();
    expect(health.length).toBeGreaterThan(20);
    for (const entry of health) {
      expect(entry).toHaveProperty('name');
      expect(typeof entry.healthy).toBe('boolean');
    }
  });
});

describe('websocket routes', () => {
  let wss: ReturnType<typeof createWebSocketServer>;
  let sockets: WebSocket[] = [];

  const connect = (path = '/v1/ws?tenant=default'): Promise<WebSocket> =>
    new Promise((resolveWs) => {
      // The server accepts upgrades through the httpServer event; tests drive
      // the mounted handler directly with a fake socket pair.
      const ws = new WebSocket(`ws://localhost:1${path}`);
      sockets.push(ws);
      resolveWs(ws);
    });

  beforeEach(() => {
    sockets = [];
    if (!tenantManager.getTenant('default')) {
      tenantManager.createTenant({ id: 'default', name: 'Default' });
    }
    const fakeHttpServer = { on: () => {} } as unknown as HttpServer;
    wss = createWebSocketServer(fakeHttpServer);
    mountWebSocketRoutes(wss);
  });

  afterEach(() => {
    for (const ws of sockets) ws.terminate();
    sockets = [];
    wsClients.clear();
    wss.close();
  });

  it('accepts an upgrade path filter helper without crashing', () => {
    // createWebSocketServer wires the upgrade handler; the handler itself is
    // exercised by serve-host integration tests. Here we assert construction.
    expect(wss).toBeDefined();
  });

  it('broadcastCognitiveEvents skips clients of other tenants', () => {
    const sent: string[] = [];
    const fakeWs = {
      readyState: WebSocket.OPEN,
      send: (data: string) => sent.push(data),
    } as unknown as WebSocket;
    const client: WSClient = {
      ws: fakeWs,
      tenantId: 'other-tenant',
      subscriptions: new Set(['cognitive.events']),
      lastPong: Date.now(),
    };
    wsClients.set(fakeWs, client);

    broadcastCognitiveEvents('default', [{ type: 'task_added' }]);
    expect(sent).toHaveLength(0);

    broadcastCognitiveEvents('other-tenant', [{ type: 'task_added' }]);
    expect(sent).toHaveLength(1);
  });

  it('broadcastCognitiveEvents respects topic subscriptions', () => {
    const sent: string[] = [];
    const fakeWs = {
      readyState: WebSocket.OPEN,
      send: (data: string) => sent.push(data),
    } as unknown as WebSocket;
    const client: WSClient = {
      ws: fakeWs,
      tenantId: 'default',
      subscriptions: new Set(['cognitive.task']),
      lastPong: Date.now(),
    };
    wsClients.set(fakeWs, client);

    broadcastCognitiveEvents('default', [{ type: 'goal_added' }]);
    expect(sent).toHaveLength(0);

    broadcastCognitiveEvents('default', [{ type: 'task_added' }]);
    expect(sent).toHaveLength(1);
  });

  it('broadcastCognitiveEvents is a no-op on an empty event list', () => {
    const sent: string[] = [];
    const fakeWs = {
      readyState: WebSocket.OPEN,
      send: (data: string) => sent.push(data),
    } as unknown as WebSocket;
    wsClients.set(fakeWs, {
      ws: fakeWs,
      tenantId: 'default',
      subscriptions: new Set(['cognitive.events']),
      lastPong: Date.now(),
    });

    broadcastCognitiveEvents('default', []);
    expect(sent).toHaveLength(0);
  });

  it('broadcastToTenant delivers to same-tenant open sockets only', () => {
    const sent: string[] = [];
    const openWs = {
      readyState: WebSocket.OPEN,
      send: (data: string) => sent.push(data),
    } as unknown as WebSocket;
    const closedWs = {
      readyState: WebSocket.CLOSED,
      send: (data: string) => sent.push(data),
    } as unknown as WebSocket;
    wsClients.set(openWs, {
      ws: openWs,
      tenantId: 'default',
      subscriptions: new Set(),
      lastPong: Date.now(),
    });
    wsClients.set(closedWs, {
      ws: closedWs,
      tenantId: 'default',
      subscriptions: new Set(),
      lastPong: Date.now(),
    });

    broadcastToTenant('default', { hello: true });
    expect(sent).toHaveLength(1);
    expect(JSON.parse(sent[0]!)).toEqual({ hello: true });
  });
});
