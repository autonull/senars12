import { Hono } from 'hono';
import { createLogger } from '@senars/util/logger';
import { createContractValidationMiddleware } from './middleware/contractValidation';
import { createRateLimitMiddleware, createTenantRateLimitMiddleware } from './middleware/rateLimit';
import { createOtelMiddleware, shutdownOtelMiddleware } from './middleware/otel';
import { createCorrelationIdMiddleware } from './middleware/correlationId';
import { createStructuredLoggingMiddleware } from './middleware/structuredLog';
import { createWsValidationMiddleware, validateWsMessage } from './middleware/wsValidation';
import { ToolManager } from '@senars/tools';
import { tenantManager } from './tenant/TenantManager';
import { createTenantMiddleware } from './tenant/isolation';
import { createKernelRoutes } from './routes/kernel';
import { createMemoryRoutes } from './routes/memory';
import { createNARRoutes } from './routes/nar';
import { createWorldsRoutes } from './routes/worlds';
import { createGameRoutes } from './routes/game';
import { createPersistenceRoutes } from './routes/persistence';
import { createTenantRoutes } from './routes/tenants';
import { createLearningRoutes } from './routes/learning';
import { createEngineRoutes } from './routes/engine';
import { createToolsRoutes } from './routes/tools';
import { createDialogueRoutes } from './routes/dialogue';
import { createOpenAPIRoutes } from './routes/openapi';
import { createMetricsRoutes } from './routes/metrics';
import { createConfigRoutes } from './routes/config';
import { createReplayRoutes } from './routes/replay';
import { createCortexRoutes } from './routes/cortex';
import { createLensesRoutes } from './routes/lenses';
import { createImaginationRoutes } from './routes/imagination';
import { createFederationRoutes } from './routes/federation';
import { createFocusRoutes } from './routes/focus';
import { createEconomyRoutes } from './routes/economy';
import { createVerificationRoutes } from './routes/verification';
import { createStudioRoutes } from './routes/studio';
export { DEFAULT_STUDIO_DIST } from './routes/studio';
import { WebSocketServer } from 'ws';
import type { Server as HttpServer } from 'node:http';
import type { ServerConfig, CapabilityRoutes, HealthStatus } from './index';

const logger = createLogger({ scope: 'server:routes' });

let capabilityInstances: CapabilityRoutes[] | null = null;
let toolManager: ToolManager | null = null;

export function getToolManager(): ToolManager {
  if (!toolManager) {
    toolManager = new ToolManager({ sandboxMode: true });
    const { discoverTools } = require('@senars/tools');
    const discoveredTools = discoverTools();
    for (const tool of discoveredTools) {
      toolManager.register(tool);
    }
    logger.info('WS ToolManager initialized', { count: discoveredTools.length });
  }
  return toolManager;
}

export function getCapabilityInstances(): CapabilityRoutes[] {
  if (!capabilityInstances) {
    capabilityInstances = [
      createKernelRoutes(),
      createMemoryRoutes(),
      createNARRoutes(),
      createWorldsRoutes(),
      createGameRoutes(),
      createPersistenceRoutes(),
      createTenantRoutes(),
      createLearningRoutes(),
      createEngineRoutes(),
      createToolsRoutes(),
      createDialogueRoutes(),
      createOpenAPIRoutes(),
      createMetricsRoutes(),
      createConfigRoutes(),
      createReplayRoutes(),
      createCortexRoutes(),
      createLensesRoutes(),
      createImaginationRoutes(),
      createFederationRoutes(),
      createFocusRoutes(),
      createEconomyRoutes(),
      createVerificationRoutes(),
      createStudioRoutes(),
    ];
  }
  return capabilityInstances;
}

export async function checkAllCapabilitiesHealth(): Promise<HealthStatus[]> {
  const instances = getCapabilityInstances();
  const results: HealthStatus[] = [];
  
  for (const cap of instances) {
    if (cap.healthCheck) {
      try {
        const health = await cap.healthCheck();
        results.push(health);
      } catch (error) {
        results.push({
          healthy: false,
          name: 'unknown',
          message: error instanceof Error ? error.message : String(error),
          timestamp: Date.now(),
        });
      }
    } else {
      results.push({
        healthy: true,
        name: 'unknown',
        message: 'No health check implemented',
        timestamp: Date.now(),
      });
    }
  }
  
  return results;
}

export function createApp(config: ServerConfig): Hono<{ Variables: { tenant?: any; validatedBody?: unknown } }> {
  const app = new Hono<{ Variables: { tenant?: any; validatedBody?: unknown } }>();

  app.use(createOtelMiddleware(config.otel));
  app.use(createCorrelationIdMiddleware());
  app.use(createTenantMiddleware());
  app.use(createStructuredLoggingMiddleware());
  app.use(createContractValidationMiddleware());
  app.use(createRateLimitMiddleware());
  app.use(createTenantRateLimitMiddleware(
    (c) => c.get('tenant')?.id,
    { default: { windowMs: 60000, maxRequests: 1000 } }
  ));

  return app;
}

export function createServerApp(config: ServerConfig): Hono<{ Variables: { tenant?: any; validatedBody?: unknown } }> {
  return createApp(config);
}

export function mountCoreRoutes(app: Hono): void {
  app.get('/v1/capabilities', async (c) => c.json({ capabilities: await checkAllCapabilitiesHealth() }));
  
  createKernelRoutes().mount(app);
  createMemoryRoutes().mount(app);
  createNARRoutes().mount(app);
  createWorldsRoutes().mount(app);
  createGameRoutes().mount(app);
  createPersistenceRoutes().mount(app);
  createTenantRoutes().mount(app);
  createLearningRoutes().mount(app);
  createEngineRoutes().mount(app);
  createToolsRoutes().mount(app);
  createDialogueRoutes().mount(app);
  createOpenAPIRoutes().mount(app);
  createMetricsRoutes().mount(app);
  createConfigRoutes().mount(app);
  createReplayRoutes().mount(app);
  createCortexRoutes().mount(app);
  createLensesRoutes().mount(app);
  createImaginationRoutes().mount(app);
  createFederationRoutes().mount(app);
  createFocusRoutes().mount(app);
  createEconomyRoutes().mount(app);
  createVerificationRoutes().mount(app);
  createStudioRoutes().mount(app);
}

const WS_HEARTBEAT_INTERVAL = 30000; // 30 seconds
const WS_HEARTBEAT_TIMEOUT = 10000; // 10 seconds

export interface WSClient {
  ws: import('ws').WebSocket;
  tenantId: string;
  subscriptions: Set<string>;
  lastPong: number;
  heartbeatTimer?: ReturnType<typeof setInterval>;
}

export const wsClients = new Map<import('ws').WebSocket, WSClient>();

/**
 * WebSocket server accepting upgrades on both `/v1/ws` (canonical) and `/ws`
 * (the ui client's same-origin default in `core/ws-client`), so the existing
 * Studio client connects unmodified.
 */
export function createWebSocketServer(httpServer: HttpServer): WebSocketServer {
  const wss = new WebSocketServer({ noServer: true });
  httpServer.on('upgrade', (req, socket, head) => {
    const { pathname } = new URL(req.url ?? '/', 'http://localhost');
    if (pathname === '/v1/ws' || pathname === '/ws') {
      wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
    } else {
      socket.destroy();
    }
  });
  return wss;
}

export function mountWebSocketRoutes(wss: import('ws').WebSocketServer): void {
  wss.on('connection', (ws, req) => {
    const url = new URL(req.url ?? '/', `http://localhost`);
    const tenantId = url.searchParams.get('tenant') ?? 'default';

    const tenant = tenantManager.getTenant(tenantId);
    if (!tenant) {
      ws.close(4001, 'Tenant not found');
      return;
    }

    const client: WSClient = { 
      ws, 
      tenantId, 
      subscriptions: new Set(),
      lastPong: Date.now(),
    };
    wsClients.set(ws, client);
    logger.info('WebSocket connected', { tenantId, clientCount: wsClients.size });

    // Start heartbeat
    client.heartbeatTimer = setInterval(() => {
      if (ws.readyState !== import('ws').WebSocket.OPEN) {
        if (client.heartbeatTimer) clearInterval(client.heartbeatTimer);
        return;
      }
      const now = Date.now();
      if (now - client.lastPong > WS_HEARTBEAT_INTERVAL + WS_HEARTBEAT_TIMEOUT) {
        logger.warn('WebSocket heartbeat timeout', { tenantId });
        ws.close(4002, 'Heartbeat timeout');
        return;
      }
      ws.send(JSON.stringify({ type: 'ping', timestamp: now }));
    }, WS_HEARTBEAT_INTERVAL);

    ws.on('message', (data) => {
      try {
        const message = JSON.parse(data.toString());
        
        // Validate message against protocol schemas
        const validation = validateWsMessage(message);
        if (!validation.success) {
          logger.warn('WS message validation failed', { 
            errors: validation.error?.flatten().fieldErrors,
            tenantId 
          });
          ws.send(JSON.stringify({ 
            type: 'error', 
            code: 'INVALID_MESSAGE', 
            message: 'Invalid message format',
            details: validation.error?.flatten() 
          }));
          return;
        }
        
        handleWebSocketMessage(ws, client, validation.data!);
      } catch (error) {
        if (error instanceof SyntaxError) {
          logger.warn('Invalid JSON in WS message', { tenantId });
          ws.send(JSON.stringify({ type: 'error', code: 'INVALID_JSON', message: 'Invalid JSON' }));
        } else {
          logger.warn('Invalid WebSocket message', { error: String(error) });
        }
      }
    });

    ws.on('close', (code, reason) => {
      if (client.heartbeatTimer) clearInterval(client.heartbeatTimer);
      wsClients.delete(ws);
      logger.info('WebSocket disconnected', { 
        tenantId, 
        clientCount: wsClients.size, 
        code, 
        reason: reason.toString() 
      });
    });

    ws.on('error', (error) => {
      logger.error('WebSocket error', error, { tenantId });
    });
  });
}

function handleWebSocketMessage(ws: import('ws').WebSocket, client: WSClient, message: any): void {
  if (message.type === 'subscribe') {
    const topic = message.topic;
    if (topic) {
      client.subscriptions.add(topic);
      logger.debug('WebSocket subscribed', { tenantId: client.tenantId, topic, subscriptions: Array.from(client.subscriptions) });
    }
  } else if (message.type === 'unsubscribe') {
    const topic = message.topic;
    if (topic) {
      client.subscriptions.delete(topic);
      logger.debug('WebSocket unsubscribed', { tenantId: client.tenantId, topic });
    }
  } else if (message.type === 'ping') {
    ws.send(JSON.stringify({ type: 'pong', timestamp: Date.now() }));
  } else if (message.type === 'pong') {
    client.lastPong = Date.now();
  } else if (message.type === 'chat.user') {
    handleChatMessage(ws, client, message);
  }
}

async function handleChatMessage(ws: import('ws').WebSocket, client: WSClient, message: any): Promise<void> {
  const content = message.content;
  const contexts = message.contexts ?? [];
  
  // Emit chat.agent.stream start
  ws.send(JSON.stringify({ type: 'chat.agent.stream', delta: '', messageId: `msg-${Date.now()}` }));
  
  try {
    const tm = getToolManager();
    
    // Simple tool detection - in production would use LLM
    const toolCall = detectToolCall(content);
    if (toolCall) {
      // Emit tool_call event
      ws.send(JSON.stringify({ 
        type: 'chat.tool_call', 
        name: toolCall.name, 
        args: toolCall.args,
        callId: `call-${Date.now()}`
      }));
      
      // Execute tool
      const result = await tm.execute(toolCall.name, toolCall.args);
      
      // Emit tool_result event
      ws.send(JSON.stringify({ 
        type: 'chat.tool_result', 
        callId: `call-${Date.now()}`,
        result: result.success ? result.result : { error: result.error },
        isError: !result.success
      }));
    }
    
    // Emit completion
    const response = toolCall ? `Executed ${toolCall.name}` : `Received: ${content}`;
    ws.send(JSON.stringify({ 
      type: 'chat.agent.complete', 
      content: response,
      messageId: `msg-${Date.now()}`
    }));
  } catch (error) {
    logger.error('Chat handling error', error, { tenantId: client.tenantId });
    ws.send(JSON.stringify({ 
      type: 'chat.agent.complete', 
      content: `Error: ${error instanceof Error ? error.message : String(error)}`,
      messageId: `msg-${Date.now()}`
    }));
  }
}

function detectToolCall(content: string): { name: string; args: Record<string, unknown> } | null {
  // Simple pattern matching for tool calls - in production use LLM
  const patterns = [
    { pattern: /sleep\s+(\d+)/i, name: 'sleep', argMap: (m: RegExpMatchArray) => ({ ms: parseInt(m[1] ?? '0', 10) }) },
    { pattern: /explain\s+(.+)/i, name: 'explain', argMap: (m: RegExpMatchArray) => ({ concept: (m[1] ?? '').trim() }) },
  ];
  
  for (const { pattern, name, argMap } of patterns) {
    const match = content.match(pattern);
    if (match) {
      return { name, args: argMap(match) };
    }
  }
  
  return null;
}

export function broadcastCognitiveEvents(tenantId: string, events: any[]): void {
  if (events.length === 0) return;
  const message = JSON.stringify({ events });

  for (const [ws, client] of wsClients) {
    if (client.tenantId !== tenantId || ws.readyState !== import('ws').WebSocket.OPEN) continue;

    const hasGeneralSubscription = client.subscriptions.has('cognitive.events');
    const hasAllSubscription = client.subscriptions.has('cognitive.all');

    if (hasGeneralSubscription || hasAllSubscription) {
      ws.send(message);
      continue;
    }

    for (const event of events) {
      const eventType = event.type?.split('_')[0];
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
    if (client.tenantId === tenantId && ws.readyState === import('ws').WebSocket.OPEN) {
      ws.send(json);
    }
  }
}