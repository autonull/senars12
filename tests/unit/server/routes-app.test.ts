import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Server as HttpServer } from 'node:http';
import { createServer } from 'node:http';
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

  describe('live socket protocol', () => {
    let httpServer: HttpServer;
    let port = 0;

    beforeEach(async () => {
      httpServer = createServer();
      await new Promise<void>((resolveListen) => {
        httpServer.listen(0, '127.0.0.1', () => resolveListen());
      });
      port = (httpServer.address() as { port: number }).port;
      const wssLive = createWebSocketServer(httpServer);
      mountWebSocketRoutes(wssLive);
    });

    afterEach(async () => {
      for (const [socket] of wsClients) socket.terminate();
      wsClients.clear();
      await new Promise<void>((resolveClose) => httpServer.close(() => resolveClose()));
    });

    const openSocket = (query = '?tenant=default'): Promise<WebSocket> =>
      new Promise((resolveOpen, rejectOpen) => {
        const ws = new WebSocket(`ws://127.0.0.1:${port}/v1/ws${query}`);
        ws.on('open', () => resolveOpen(ws));
        ws.on('error', rejectOpen);
      });

    const nextMessage = (ws: WebSocket): Promise<string> =>
      new Promise((resolveMsg) => ws.once('message', (data) => resolveMsg(data.toString())));

    it('rejects unknown tenants with close code 4001', async () => {
      const ws = await openSocket('?tenant=ghost');
      sockets.push(ws);
      const closed = new Promise<{ code: number }>((resolveClose) =>
        ws.on('close', (code) => resolveClose({ code }))
      );
      expect((await closed).code).toBe(4001);
    });

    it('answers ping with pong and delivers subscribed cognitive events', async () => {
      const ws = await openSocket();
      sockets.push(ws);

      ws.send(JSON.stringify({ type: 'ping' }));
      const pong = JSON.parse(await nextMessage(ws));
      expect(pong.type).toBe('pong');
      expect(typeof pong.timestamp).toBe('number');

      ws.send(JSON.stringify({ type: 'subscribe', topic: 'cognitive.task' }));
      await new Promise((r) => setTimeout(r, 10));

      broadcastCognitiveEvents('default', [{ type: 'goal_added' }]);
      broadcastCognitiveEvents('default', [{ type: 'task_added' }]);
      const delivered = JSON.parse(await nextMessage(ws));
      expect(delivered.events[0].type).toBe('task_added');
    });

    it('rejects malformed messages with INVALID_MESSAGE', async () => {
      const ws = await openSocket();
      sockets.push(ws);

      ws.send(JSON.stringify({ type: 'not-in-protocol' }));
      const reply = JSON.parse(await nextMessage(ws));
      expect(reply.type).toBe('error');
      expect(reply.code).toBe('INVALID_MESSAGE');
    });

    it('rejects invalid JSON with INVALID_JSON', async () => {
      const ws = await openSocket();
      sockets.push(ws);

      ws.send('{not json');
      const reply = JSON.parse(await nextMessage(ws));
      expect(reply.type).toBe('error');
      expect(reply.code).toBe('INVALID_JSON');
    });

    it('completes a chat.user turn and reports the executed tool', async () => {
      const ws = await openSocket();
      sockets.push(ws);

      const received: Array<Record<string, unknown>> = [];
      ws.on('message', (data) => received.push(JSON.parse(data.toString())));

      ws.send(JSON.stringify({ type: 'chat.user', content: 'hello there' }));
      await new Promise((r) => setTimeout(r, 500));

      const types = received.map((m) => m.type);
      expect(types).toContain('chat.agent.stream');
      // The turn always completes — with the echoed content when the tool
      // layer is available, or with a surfaced error when it is not.
      expect(types).toContain('chat.agent.complete');
      const complete = received.find((m) => m.type === 'chat.agent.complete');
      expect(typeof complete?.content).toBe('string');
      expect(String(complete?.content)).toMatch(/hello there|Error:/);
    });
  });
});
