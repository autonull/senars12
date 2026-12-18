import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { WebSocketServer } from 'ws';
import { createServer } from 'http';
import { createDialogueRoutes } from './routes/dialogue';
import { createNARRoutes } from './routes/nar';
import { createKernelRoutes } from './routes/kernel';
import { createMemoryRoutes } from './routes/memory';
import { createToolsRoutes } from './routes/tools';
import { createEngineRoutes } from './routes/engine';
import { createLearningRoutes } from './routes/learning';
import { createTenantRoutes } from './routes/tenants';
import { createPersistenceRoutes } from './routes/persistence';
import { createGameRoutes } from './routes/game';
import { createWorldsRoutes } from './routes/worlds';
import { createVerificationRoutes } from './routes/verification';
import { createEconomyRoutes } from './routes/economy';
import { createFocusRoutes } from './routes/focus';
import { createFederationRoutes } from './routes/federation';
import { createImaginationRoutes } from './routes/imagination';
import { createLensesRoutes } from './routes/lenses';
import { createCortexRoutes } from './routes/cortex';
import { createReplayRoutes } from './routes/replay';
import { createConfigRoutes } from './routes/config';
import { createMetricsRoutes } from './routes/metrics';
import { createOpenAPIRoutes } from './routes/openapi';
import { createRateLimitMiddleware } from './middleware/rateLimit';
import { createContractValidationMiddleware } from './middleware/contractValidation';
import { DialogueCapture, Reconsolidator } from '@senars/dialogue';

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

function registerBuiltinCapabilities(): void {
  const dialogueCapture = new DialogueCapture();
  const reconsolidator = new Reconsolidator();
  
  registerCapability(createDialogueRoutes(dialogueCapture, reconsolidator));
  registerCapability(createNARRoutes());
  registerCapability(createKernelRoutes());
  registerCapability(createMemoryRoutes());
  registerCapability(createToolsRoutes());
  registerCapability(createEngineRoutes());
  registerCapability(createLearningRoutes());
  registerCapability(createGameRoutes());
  registerCapability(createWorldsRoutes());
  registerCapability(createVerificationRoutes());
  registerCapability(createEconomyRoutes());
  registerCapability(createFocusRoutes());
  registerCapability(createFederationRoutes());
  registerCapability(createImaginationRoutes());
  registerCapability(createLensesRoutes());
  registerCapability(createCortexRoutes());
  registerCapability(createReplayRoutes());
  registerCapability(createConfigRoutes());
  registerCapability(createMetricsRoutes());
  registerCapability(createOpenAPIRoutes());
  registerCapability(createTenantRoutes());
  registerCapability(createPersistenceRoutes());
}

function createApp(config: ServerConfig): Hono {
  registerBuiltinCapabilities();
  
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

  for (const cap of capabilities) {
    cap.mount(app);
  }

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
  const app = createApp(config);
  mountCoreRoutes(app);

  const httpServer = createServer((req, res) => {
    return app.fetch(req, res);
  });

  const wss = new WebSocketServer({ server: httpServer, path: '/v1/ws' });
  mountWebSocketRoutes(wss);

  httpServer.listen(config.port, () => {
    console.log(`REST API: http://localhost:${config.port}`);
    console.log(`WebSocket: ws://localhost:${config.port}/v1/ws`);
    console.log(`OpenAPI: http://localhost:${config.port}/v1/openapi`);
    console.log(`Metrics: http://localhost:${config.port}/v1/metrics/metrics`);
    console.log(`Health: http://localhost:${config.port}/health`);
    console.log(`Ready: http://localhost:${config.port}/ready`);
  });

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