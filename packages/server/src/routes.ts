import { Hono } from 'hono';
import { createLogger } from '@senars/util/logger';
import { createContractValidationMiddleware } from './middleware/contractValidation';
import { createRateLimitMiddleware, createTenantRateLimitMiddleware } from './middleware/rateLimit';
import { createOtelMiddleware, shutdownOtelMiddleware } from './middleware/otel';
import { createCorrelationIdMiddleware } from './middleware/correlationId';
import { createStructuredLoggingMiddleware } from './middleware/structuredLog';
import { tenantManager } from './tenant/TenantManager';
import { capabilities } from './capabilities';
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
import type { ServerConfig, CapabilityRoutes, HealthStatus } from './index';

const logger = createLogger({ scope: 'server:routes' });

let capabilityInstances: CapabilityRoutes[] | null = null;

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
  app.use(createStructuredLoggingMiddleware());
  app.use(createContractValidationMiddleware());
  app.use(createRateLimitMiddleware());
  app.use(createTenantRateLimitMiddleware(
    (c) => c.get('tenant')?.id,
    { default: { windowMs: 60000, maxRequests: 1000 } }
  ));

  return app;
}

export function createServerApp(config: ServerConfig): Hono {
  return createApp(config);
}

export function mountCoreRoutes(app: Hono): void {
  app.get('/v1/capabilities', (c) => c.json({ capabilities: capabilities.map(() => ({})) }));
  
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
}

const WS_HEARTBEAT_INTERVAL = 30000; // 30 seconds
const WS_HEARTBEAT_TIMEOUT = 10000; // 10 seconds

interface WSClient {
  ws: import('ws').WebSocket;
  tenantId: string;
  subscriptions: Set<string>;
  lastPong: number;
  heartbeatTimer?: ReturnType<typeof setInterval>;
}

export const wsClients = new Map<import('ws').WebSocket, WSClient>();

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
        handleWebSocketMessage(ws, client, message);
      } catch (error) {
        logger.warn('Invalid WebSocket message', { error: String(error) });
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
  }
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