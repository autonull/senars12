import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer, Server } from 'http';
import { createRateLimitMiddleware } from './middleware/rateLimit';
import { createContractValidationMiddleware } from './middleware/contractValidation';
import { createOtelMiddleware, shutdownOtelMiddleware } from './middleware/otel';
import { getRequestListener } from '@hono/node-server';
import { tenantManager } from './tenant/TenantManager';
import { createLogger } from '@senars/util/logger';
import { 
  CognitiveEventsMsg,
  ChatUserMsg,
  ChatAgentStream,
  ChatAgentComplete,
  SyncRequest,
  StateSnapshot,
  CognitiveDelta,
  TelemetryMsg,
  LensListMsg,
  LensDefinedMsg,
  LensFieldsMsg,
  NodeHistoryMsg,
  LMStatusMsg,
  LMStatusRequest,
  LMSwitchMsg,
  ConfigSchemaMsg,
  ConfigSetMsg,
  LensSet,
  FocusSet,
  ObjectSetMsg,
  LensDefineMsg,
  NodeHistoryRequestMsg,
  ServerError,
  UiCommandMsg,
  ReasoningControlResponse,
  CycleStateMsg,
  CycleStepMsg,
  CyclePauseMsg,
  CycleResumeMsg,
  CycleRewindMsg,
  ReasoningSubmitMsg,
  ReasoningAskMsg,
  ReasoningStepMsg,
  ReasoningRunMsg,
  ReasoningAbortMsg,
  ReasoningRetractMsg,
  ReasoningReviseMsg,
  ReasoningAddGoalMsg,
  ReasoningAdjustBudgetMsg,
  ReasoningAdjustProviderMsg,
  IncomingFromClient,
  IncomingFromServer
} from '@senars/protocol';
import { ToolManager } from '@senars/tools/impls/ToolManager';
import { discoverTools } from '@senars/tools';
import { startMcpHttpServer, stopMcpServer } from './mcp';

declare module 'hono' {
  interface ContextVariableMap {
    validatedBody?: unknown;
  }
}

const logger = createLogger({ scope: 'server', format: 'json' });

export interface ServerConfig {
  port: number;
  wsPort: number;
  mcpPort: number;
  metricsPort: number;
  apiKey?: string;
  otel?: {
    serviceName?: string;
    otlpEndpoint?: string;
    enabled?: boolean;
  };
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
  const routeFactories = await Promise.allSettled([
    import('./routes/dialogue').then(m => ({ name: 'dialogue', factory: m.createDialogueRoutes })),
    import('./routes/nar').then(m => ({ name: 'nar', factory: m.createNARRoutes })),
    import('./routes/kernel').then(m => ({ name: 'kernel', factory: m.createKernelRoutes })),
    import('./routes/memory').then(m => ({ name: 'memory', factory: m.createMemoryRoutes })),
    import('./routes/tools').then(m => ({ name: 'tools', factory: m.createToolsRoutes })),
    import('./routes/engine').then(m => ({ name: 'engine', factory: m.createEngineRoutes })),
    import('./routes/learning').then(m => ({ name: 'learning', factory: m.createLearningRoutes })),
    import('./routes/game').then(m => ({ name: 'game', factory: m.createGameRoutes })),
    import('./routes/worlds').then(m => ({ name: 'worlds', factory: m.createWorldsRoutes })),
    import('./routes/verification').then(m => ({ name: 'verification', factory: m.createVerificationRoutes })),
    import('./routes/economy').then(m => ({ name: 'economy', factory: m.createEconomyRoutes })),
    import('./routes/focus').then(m => ({ name: 'focus', factory: m.createFocusRoutes })),
    import('./routes/federation').then(m => ({ name: 'federation', factory: m.createFederationRoutes })),
    import('./routes/imagination').then(m => ({ name: 'imagination', factory: m.createImaginationRoutes })),
    import('./routes/lenses').then(m => ({ name: 'lenses', factory: m.createLensesRoutes })),
    import('./routes/cortex').then(m => ({ name: 'cortex', factory: m.createCortexRoutes })),
    import('./routes/replay').then(m => ({ name: 'replay', factory: m.createReplayRoutes })),
    import('./routes/config').then(m => ({ name: 'config', factory: m.createConfigRoutes })),
    import('./routes/metrics').then(m => ({ name: 'metrics', factory: m.createMetricsRoutes })),
    import('./routes/openapi').then(m => ({ name: 'openapi', factory: m.createOpenAPIRoutes })),
    import('./routes/tenants').then(m => ({ name: 'tenants', factory: m.createTenantRoutes })),
    import('./routes/persistence').then(m => ({ name: 'persistence', factory: m.createPersistenceRoutes })),
  ]);

  for (const result of routeFactories) {
    if (result.status === 'fulfilled') {
      try {
        registerCapability(result.value.factory());
        logger.info('Registered capability', { capability: result.value.name });
      } catch (error) {
        logger.warn('Failed to initialize capability', {
          capability: result.value.name,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    } else {
      logger.warn('Failed to load capability', { error: result.reason instanceof Error ? result.reason.message : String(result.reason) });
    }
  }
}

interface TenantContext {
  tenantId: string;
}

function createApp(config: ServerConfig): Hono {
  const app = new Hono<{ Variables: { tenant?: TenantContext; validatedBody?: unknown } }>();

  app.use('*', cors());
  
  // OTel tracing middleware (first to capture full request lifecycle)
  app.use('*', createOtelMiddleware(config.otel ?? {}));

  // Global rate limiting (100 req/min per IP)
  app.use('*', createRateLimitMiddleware({ windowMs: 60000, maxRequests: 100 }));

  app.get('/health', (c) => c.json({ status: 'ok', timestamp: Date.now() }));
  app.get('/ready', (c) => c.json({ status: 'ready', timestamp: Date.now(), uptime: process.uptime() }));

  // Contract validation (Zod schema validation for known routes)
  app.use('*', createContractValidationMiddleware());

  // Tenant context extraction middleware
  app.use('*', async (c, next) => {
    const tenantId = c.req.header('x-tenant-id') ?? 'default';
    const tenant = tenantManager.getTenant(tenantId);
    if (!tenant) {
      return c.json({ error: 'Tenant not found', tenantId }, 404);
    }
    c.set('tenant', { tenantId });
    await next();
  });

  if (config.apiKey) {
    app.use('*', async (c, next) => {
      const auth = c.req.header('Authorization');
      if (auth !== `Bearer ${config.apiKey}`) {
        return c.json({ error: 'Unauthorized' }, 401);
      }
      await next();
    });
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
}

interface WSClient {
  ws: WebSocket;
  tenantId: string;
  subscriptions: Set<string>;
}

const wsClients = new Map<WebSocket, WSClient>();

function mountWebSocketRoutes(wss: WebSocketServer): void {
  wss.on('connection', (ws, req) => {
    const url = new URL(req.url ?? '/', `http://localhost`);
    const tenantId = url.searchParams.get('tenant') ?? 'default';
    
    const tenant = tenantManager.getTenant(tenantId);
    if (!tenant) {
      ws.close(4001, 'Tenant not found');
      return;
    }

    const client: WSClient = { ws, tenantId, subscriptions: new Set() };
    wsClients.set(ws, client);

    logger.info('WebSocket connected', { tenantId, clientCount: wsClients.size });

    ws.on('message', async (data) => {
      try {
        const msg = JSON.parse(data.toString());
        await handleWSMessage(client, msg);
      } catch (error) {
        logger.warn('Invalid WebSocket message', { error: error instanceof Error ? error.message : String(error) });
        ws.send(JSON.stringify({ type: 'error', error: 'Invalid message format' }));
      }
    });

    ws.on('close', () => {
      wsClients.delete(ws);
      logger.info('WebSocket disconnected', { tenantId, clientCount: wsClients.size });
    });

    ws.on('error', (error) => {
      logger.error('WebSocket error', error, { tenantId });
    });

    // Send welcome message
    ws.send(JSON.stringify({ type: 'welcome', tenantId, timestamp: Date.now() }));
  });
}

async function handleWSMessage(client: WSClient, msg: any): Promise<void> {
  const { ws, tenantId } = client;

  // Validate incoming message against protocol schema
  const parseResult = IncomingFromClient.safeParse(msg);
  if (!parseResult.success) {
    logger.warn('Invalid WebSocket message format', { 
      error: parseResult.error.message,
      tenantId 
    });
    ws.send(JSON.stringify(ServerError.parse({ 
      code: 'INVALID_MESSAGE', 
      message: 'Invalid message format' 
    })));
    return;
  }

  const protocolMsg = parseResult.data;

  switch (protocolMsg.type) {
    case 'chat.user': {
      // Echo with streaming protocol
      ws.send(JSON.stringify(ChatAgentStream.parse({ type: 'chat.agent.stream', delta: 'Processing...' })));
      ws.send(JSON.stringify(ChatAgentComplete.parse({ 
        type: 'chat.agent.complete', 
        content: 'Response received', 
        messageId: crypto.randomUUID() 
      })));
      break;
    }
    case 'sync.request': {
      // Send state snapshot
      ws.send(JSON.stringify(StateSnapshot.parse({ 
        type: 'state.snapshot', 
        seqId: Date.now(), 
        data: { graph: { nodes: [], edges: [] }, workingMemory: [], config: {} } 
      })));
      break;
    }
    case 'lens.set': {
      ws.send(JSON.stringify({ type: 'lens.ack', lensId: protocolMsg.lens }));
      break;
    }
    case 'focus.set': {
      ws.send(JSON.stringify({ type: 'focus.ack', term: protocolMsg.term }));
      break;
    }
    case 'object.set': {
      ws.send(JSON.stringify({ type: 'object.ack', objectId: protocolMsg.objectId }));
      break;
    }
    case 'lens.define': {
      ws.send(JSON.stringify(LensDefinedMsg.parse({ 
        type: 'lens.defined', 
        lens: protocolMsg.lens 
      })));
      break;
    }
    case 'lens.fields': {
      ws.send(JSON.stringify(LensFieldsMsg.parse({ 
        type: 'lens.fields', 
        fields: [] 
      })));
      break;
    }
    case 'node.history.request': {
      ws.send(JSON.stringify(NodeHistoryMsg.parse({ 
        type: 'node.history', 
        term: protocolMsg.term, 
        history: [] 
      })));
      break;
    }
    case 'lm.status.request': {
      ws.send(JSON.stringify(LMStatusMsg.parse({ 
        type: 'lm.status', 
        data: { provider: 'local', model: 'default' } 
      })));
      break;
    }
    case 'lm.switch': {
      ws.send(JSON.stringify(LMStatusMsg.parse({ 
        type: 'lm.status', 
        data: { provider: protocolMsg.provider, model: protocolMsg.model } 
      })));
      break;
    }
    case 'config.schema': {
      ws.send(JSON.stringify(ConfigSchemaMsg.parse({ 
        type: 'config.schema', 
        schema: {} 
      })));
      break;
    }
    case 'config.set': {
      ws.send(JSON.stringify(ConfigSchemaMsg.parse({ 
        type: 'config.schema', 
        schema: { [protocolMsg.key]: protocolMsg.value } 
      })));
      break;
    }
    case 'reasoning.submit':
    case 'reasoning.ask':
    case 'reasoning.step':
    case 'reasoning.run':
    case 'reasoning.abort':
    case 'reasoning.retract':
    case 'reasoning.revise':
    case 'reasoning.add_goal':
    case 'reasoning.adjust_budget':
    case 'reasoning.adjust_provider': {
      ws.send(JSON.stringify(ReasoningControlResponse.parse({ 
        type: 'reasoning.response', 
        requestId: protocolMsg.requestId, 
        status: 'accepted' 
      })));
      break;
    }
    case 'cycle.step':
    case 'cycle.pause':
    case 'cycle.resume':
    case 'cycle.rewind': {
      ws.send(JSON.stringify(CycleStateMsg.parse({ 
        type: 'cycle.state', 
        state: 'running', 
        cycleCount: 0 
      })));
      break;
    }
    case 'ping': {
      ws.send(JSON.stringify({ type: 'pong', timestamp: Date.now() }));
      break;
    }
    // Legacy message types (backward compatibility)
    case 'chat': {
      ws.send(JSON.stringify({ type: 'content', delta: 'Streaming response...' }));
      ws.send(JSON.stringify({ type: 'done' }));
      break;
    }
    case 'tool_call': {
      ws.send(JSON.stringify({
        type: 'tool_result',
        toolResult: { toolCallId: msg.id, name: msg.name, result: {} }
      }));
      break;
    }
    case 'subscribe': {
      if (msg.events && Array.isArray(msg.events)) {
        for (const event of msg.events) {
          client.subscriptions.add(event);
        }
        ws.send(JSON.stringify({ type: 'subscribed', events: Array.from(client.subscriptions) }));
      }
      break;
    }
    case 'unsubscribe': {
      if (msg.events && Array.isArray(msg.events)) {
        for (const event of msg.events) {
          client.subscriptions.delete(event);
        }
        ws.send(JSON.stringify({ type: 'unsubscribed', events: Array.from(client.subscriptions) }));
      }
      break;
    }
    case 'cognitive.subscribe': {
      const eventTypes = ['belief', 'goal', 'contradiction', 'drive', 'tool', 'all'];
      if (msg.eventTypes && Array.isArray(msg.eventTypes)) {
        for (const eventType of msg.eventTypes) {
          if (eventTypes.includes(eventType)) {
            client.subscriptions.add(`cognitive.${eventType}`);
          }
        }
        ws.send(JSON.stringify({ 
          type: 'cognitive.subscribed', 
          eventTypes: Array.from(client.subscriptions).filter(s => s.startsWith('cognitive.')) 
        }));
      }
      break;
    }
    case 'cognitive.unsubscribe': {
      if (msg.eventTypes && Array.isArray(msg.eventTypes)) {
        for (const eventType of msg.eventTypes) {
          client.subscriptions.delete(`cognitive.${eventType}`);
        }
        ws.send(JSON.stringify({ 
          type: 'cognitive.unsubscribed', 
          eventTypes: Array.from(client.subscriptions).filter(s => s.startsWith('cognitive.')) 
        }));
      }
      break;
    }
    default: {
      ws.send(JSON.stringify(ServerError.parse({ 
        code: 'UNKNOWN_MESSAGE_TYPE', 
        message: `Unknown message type: ${(protocolMsg as any).type}` 
      })));
    }
  }
}

export function broadcastCognitiveEvents(tenantId: string, events: any[]): void {
  if (events.length === 0) return;

  const message = JSON.stringify(CognitiveEventsMsg.parse({ events }));
  
  for (const [ws, client] of wsClients) {
    if (client.tenantId !== tenantId || ws.readyState !== WebSocket.OPEN) continue;
    
    // Check if client subscribes to cognitive events (general or specific types)
    const hasGeneralSubscription = client.subscriptions.has('cognitive.events');
    const hasAllSubscription = client.subscriptions.has('cognitive.all');
    
    if (hasGeneralSubscription || hasAllSubscription) {
      ws.send(message);
      continue;
    }
    
    // Check for specific event type subscriptions
    // Events have a 'type' field like 'belief_revised', 'goal_achieved', etc.
    for (const event of events) {
      const eventType = event.type?.split('_')[0]; // 'belief_revised' -> 'belief'
      if (eventType && client.subscriptions.has(`cognitive.${eventType}`)) {
        ws.send(message);
        break;
      }
    }
  }
}

export function broadcastToTenant(tenantId: string, message: object): void {
  const json = JSON.stringify(message);
  for (const [ws, client] of wsClients) {
    if (client.tenantId === tenantId && ws.readyState === WebSocket.OPEN) {
      ws.send(json);
    }
  }
}

export async function startServer(config: ServerConfig): Promise<void> {
  logger.info('Starting server...');
  
  // Create default tenant if it doesn't exist
  if (!tenantManager.getTenant('default')) {
    tenantManager.createTenant({ id: 'default', profile: 'agent' });
    logger.info('Created default tenant');
  }

  try {
    await registerBuiltinCapabilities();
    logger.info('Capabilities registered');
  } catch (error) {
    logger.error('Failed to register capabilities', error);
  }
  
  const app = createApp(config);
  mountCoreRoutes(app);

  for (const cap of capabilities) {
    cap.mount(app);
  }

  const httpServer: Server = createServer(getRequestListener(app.fetch));
  httpServer.listen(config.port, '0.0.0.0', () => {
    logger.info('Server started', {
      rest: `http://localhost:${config.port}`,
      websocket: `ws://localhost:${config.port}/v1/ws`,
      openapi: `http://localhost:${config.port}/v1/openapi`,
      metrics: `http://localhost:${config.port}/v1/metrics/metrics`,
      health: `http://localhost:${config.port}/health`,
      ready: `http://localhost:${config.port}/ready`,
    });
  });

  const wss = new WebSocketServer({ server: httpServer, path: '/v1/ws' });
  mountWebSocketRoutes(wss);

  // Initialize ToolManager for MCP
  const toolManager = new ToolManager({ sandboxMode: true });
  
  // Discover and register tools
  const discoveredTools = discoverTools();
  for (const tool of discoveredTools) {
    toolManager.register(tool);
  }
  logger.info('Tools registered', { count: discoveredTools.length });
  
  // Start MCP HTTP server
  await startMcpHttpServer({ port: config.mcpPort, toolManager, path: '/mcp' });

  // Graceful shutdown
  const shutdown = async () => {
    logger.info('Shutting down...');
    await shutdownOtelMiddleware();
    await stopMcpServer();
    httpServer.close();
    for (const [ws] of wsClients) {
      ws.close();
    }
    process.exit(0);
  };

  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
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
    apiKey: process.env.API_KEY,
    otel: {
      serviceName: process.env.OTEL_SERVICE_NAME ?? 'senars-server',
      otlpEndpoint: process.env.OTEL_EXPORTER_OTLP_ENDPOINT,
      enabled: process.env.OTEL_ENABLED !== 'false',
    },
  };

  await startServer(config);
}