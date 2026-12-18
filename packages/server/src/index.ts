import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { WebSocketServer } from 'ws';
import { createServer } from 'http';
import { createRateLimitMiddleware } from './middleware/rateLimit';
import { createContractValidationMiddleware } from './middleware/contractValidation';
import { serve } from '@hono/node-server';

export interface ServerConfig {
  port: number;
  wsPort: number;
  mcpPort: number;
  metricsPort: number;
  apiKey?: string;
}

export interface CapabilityRoutes {
  mount(app: Hono): void;
}

const capabilities: CapabilityRoutes[] = [];

export { capabilities };

export function registerCapability(routes: CapabilityRoutes): void {
  capabilities.push(routes);
}

async function registerBuiltinCapabilities(): Promise<void> {
  const routeModules = [
    { name: 'dialogue', factory: () => import('./routes/dialogue').then(m => m.createDialogueRoutes) },
    { name: 'nar', factory: () => import('./routes/nar').then(m => m.createNARRoutes) },
    { name: 'kernel', factory: () => import('./routes/kernel').then(m => m.createKernelRoutes) },
    { name: 'memory', factory: () => import('./routes/memory').then(m => m.createMemoryRoutes) },
    { name: 'tools', factory: () => import('./routes/tools').then(m => m.createToolsRoutes) },
    { name: 'engine', factory: () => import('./routes/engine').then(m => m.createEngineRoutes) },
    { name: 'learning', factory: () => import('./routes/learning').then(m => m.createLearningRoutes) },
    { name: 'game', factory: () => import('./routes/game').then(m => m.createGameRoutes) },
    { name: 'worlds', factory: () => import('./routes/worlds').then(m => m.createWorldsRoutes) },
    { name: 'verification', factory: () => import('./routes/verification').then(m => m.createVerificationRoutes) },
    { name: 'economy', factory: () => import('./routes/economy').then(m => m.createEconomyRoutes) },
    { name: 'focus', factory: () => import('./routes/focus').then(m => m.createFocusRoutes) },
    { name: 'federation', factory: () => import('./routes/federation').then(m => m.createFederationRoutes) },
    { name: 'imagination', factory: () => import('./routes/imagination').then(m => m.createImaginationRoutes) },
    { name: 'lenses', factory: () => import('./routes/lenses').then(m => m.createLensesRoutes) },
    { name: 'cortex', factory: () => import('./routes/cortex').then(m => m.createCortexRoutes) },
    { name: 'replay', factory: () => import('./routes/replay').then(m => m.createReplayRoutes) },
    { name: 'config', factory: () => import('./routes/config').then(m => m.createConfigRoutes) },
    { name: 'metrics', factory: () => import('./routes/metrics').then(m => m.createMetricsRoutes) },
    { name: 'openapi', factory: () => import('./routes/openapi').then(m => m.createOpenAPIRoutes) },
    { name: 'tenants', factory: () => import('./routes/tenants').then(m => m.createTenantRoutes) },
    { name: 'persistence', factory: () => import('./routes/persistence').then(m => m.createPersistenceRoutes) },
  ];

  for (const mod of routeModules) {
    try {
      const factory = await mod.factory();
      registerCapability(factory());
      console.log(`Registered capability: ${mod.name}`);
    } catch (error) {
      console.warn(`Failed to load capability ${mod.name}:`, error instanceof Error ? error.message : error);
    }
  }
}

function createApp(config: ServerConfig): Hono {
  const app = new Hono();

  app.use('*', cors());
  
  // Global rate limiting (100 req/min per IP)
  app.use('*', createRateLimitMiddleware({ windowMs: 60000, maxRequests: 100 }));

  // Contract validation (Zod schema validation for known routes)
  app.use('*', createContractValidationMiddleware());

  if (config.apiKey) {
    app.use('*', async (c, next) => {
      const auth = c.req.header('Authorization');
      if (auth !== `Bearer ${config.apiKey}`) {
        return c.json({ error: 'Unauthorized' }, 401);
      }
      await next();
    });
  }

  app.get('/health', (c) => c.json({ status: 'ok', timestamp: Date.now() }));
  app.get('/ready', (c) => c.json({ status: 'ready', timestamp: Date.now(), uptime: process.uptime() }));

  return app;
}

function mountCoreRoutes(app: Hono): void {
  app.get('/v1/capabilities', (c) => c.json({ capabilities: capabilities.map(() => ({})) }));

  app.post('/v1/chat', async (c) => {
    const { messages } = await c.req.json();
    return c.json({ response: 'Chat endpoint - implement streaming via WS' });
  });

  app.post('/v1/tool/:name', async (c) => {
    const name = c.req.param('name');
    const args = await c.req.json();
    return c.json({ result: `Tool ${name} executed`, args });
  });

  app.post('/v1/state/save', async (c) => {
    return c.json({ state: {}, timestamp: Date.now() });
  });

  app.post('/v1/state/load', async (c) => {
    await c.req.json();
    return c.json({ success: true });
  });

  app.get('/v1/admin/tenants', async (c) => {
    return c.json({ tenants: [] });
  });

  app.post('/v1/admin/tenants', async (c) => {
    const tenant = await c.req.json();
    return c.json({ ...tenant, createdAt: Date.now(), updatedAt: Date.now() });
  });

  app.get('/v1/admin/tenants/:id', async (c) => {
    return c.json({ id: c.req.param('id'), config: {} });
  });

  app.patch('/v1/admin/tenants/:id', async (c) => {
    const id = c.req.param('id');
    const config = await c.req.json();
    return c.json({ id, config, updatedAt: Date.now() });
  });

  app.delete('/v1/admin/tenants/:id', async (c) => {
    return c.json({ success: true });
  });
}

function mountWebSocketRoutes(wss: WebSocketServer): void {
  wss.on('connection', (ws) => {
    ws.on('message', (data) => {
      try {
        const msg = JSON.parse(data.toString());
        if (msg.type === 'chat') {
          ws.send(JSON.stringify({ type: 'content', delta: 'Streaming response...' }));
          ws.send(JSON.stringify({ type: 'done' }));
        } else if (msg.type === 'tool_call') {
          ws.send(JSON.stringify({
            type: 'tool_result',
            toolResult: { toolCallId: msg.id, name: msg.name, result: {} }
          }));
        }
      } catch {
        ws.send(JSON.stringify({ type: 'error', error: 'Invalid message' }));
      }
    });
  });
}

export async function startServer(config: ServerConfig): Promise<void> {
  console.log('Starting server...');
  try {
    await registerBuiltinCapabilities();
    console.log('Capabilities registered');
  } catch (error) {
    console.error('Failed to register capabilities:', error);
  }
  
  const app = createApp(config);
  mountCoreRoutes(app);

  for (const cap of capabilities) {
    cap.mount(app);
  }

  // Use Hono's Node.js server adapter
  const httpServer = serve({
    fetch: app.fetch,
    port: config.port,
    hostname: '0.0.0.0'
  }, () => {
    console.log(`REST API: http://localhost:${config.port}`);
    console.log(`WebSocket: ws://localhost:${config.port}/v1/ws`);
    console.log(`OpenAPI: http://localhost:${config.port}/v1/openapi`);
    console.log(`Metrics: http://localhost:${config.port}/v1/metrics/metrics`);
    console.log(`Health: http://localhost:${config.port}/health`);
    console.log(`Ready: http://localhost:${config.port}/ready`);
  });

  // Attach WebSocket server to the HTTP server
  const wss = new WebSocketServer({ server: httpServer, path: '/v1/ws' });
  mountWebSocketRoutes(wss);

  // MCP server on separate port
  const mcpServer = createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ jsonrpc: '2.0', result: { tools: [] }, id: 1 }));
  });
  mcpServer.listen(config.mcpPort, () => {
    console.log(`MCP: http://localhost:${config.mcpPort}`);
  });
}

export function createServerApp(config: ServerConfig): Hono {
  return createApp(config);
}

if (import.meta.main) {
  const config: ServerConfig = {
    port: Number(process.env.PORT) || 3000,
    wsPort: Number(process.env.WS_PORT) || 3001,
    mcpPort: Number(process.env.MCP_PORT) || 3002,
    metricsPort: Number(process.env.METRICS_PORT) || 9090,
    apiKey: process.env.API_KEY
  };
  await startServer(config);
}