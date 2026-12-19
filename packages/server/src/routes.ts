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
import type { ServerConfig } from './index';

const logger = createLogger({ scope: 'server:routes' });

export interface WSClient {
  ws: import('ws').WebSocket;
  tenantId: string;
  subscriptions: Set<string>;
}

export const wsClients = new Map<import('ws').WebSocket, WSClient>();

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

export function mountWebSocketRoutes(wss: import('ws').WebSocketServer): void {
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

    ws.on('message', (data) => {
      try {
        const message = JSON.parse(data.toString());
        handleWebSocketMessage(ws, client, message);
      } catch (error) {
        logger.warn('Invalid WebSocket message', { error: String(error) });
      }
    });

    ws.on('close', () => {
      wsClients.delete(ws);
      logger.info('WebSocket disconnected', { tenantId, clientCount: wsClients.size });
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