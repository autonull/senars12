import { createServer as createHttpServer, Server, IncomingMessage, ServerResponse } from 'http';
import { WebSocketServer } from 'ws';
import { getRequestListener } from '@hono/node-server';
import { createLogger } from '@senars/util/logger';
import { TenantManager } from './tenant/TenantManager';
import { createApp, mountCoreRoutes, mountWebSocketRoutes, broadcastCognitiveEvents, broadcastToTenant, wsClients } from './routes';
import { startMcpHttpServer, startMcpStdioServer, stopMcpServer, createMcpServer } from './mcp';
import { ToolManager, discoverTools } from '@senars/tools';
import { registerBuiltinCapabilities } from './capabilities';
import { shutdownOtelMiddleware } from './middleware/otel';
import { validateConfig, loadConfigFromEnv, type ServerConfig } from './config';

const logger = createLogger({ scope: 'server:lifecycle' });

export interface ServerContext {
  httpServer: Server;
  wss: WebSocketServer;
  toolManager: ToolManager;
  config: ServerConfig;
}

const SHUTDOWN_TIMEOUT_MS = 5000;
let isShuttingDown = false;
let activeRequests = 0;

export function trackRequest(): void {
  activeRequests++;
}

export function releaseRequest(): void {
  activeRequests = Math.max(0, activeRequests - 1);
}

function createRequestTrackingListener(fetch: (req: Request) => Promise<Response>) {
  return async (req: IncomingMessage, res: ServerResponse) => {
    if (isShuttingDown) {
      res.writeHead(503, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Server shutting down' }));
      return;
    }
    trackRequest();
    try {
      const request = new Request(req.url ?? '/', {
        method: req.method,
        headers: req.headers as HeadersInit,
        body: req.method !== 'GET' && req.method !== 'HEAD' ? req : undefined,
      });
      const response = await fetch(request);
      res.writeHead(response.status, Object.fromEntries(response.headers));
      res.end(await response.text());
    } catch (error) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Internal server error' }));
    } finally {
      releaseRequest();
    }
  };
}

export async function startServer(config: ServerConfig): Promise<ServerContext> {
  const validatedConfig = validateConfig(config);
  logger.info('Starting server...');

  const tenantManager = TenantManager.getInstance();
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

  const app = createApp(validatedConfig);
  mountCoreRoutes(app);

  const fetch = app.fetch;
  const httpServer = createHttpServer(createRequestTrackingListener(fetch));
  
  const wss = new WebSocketServer({ server: httpServer, path: '/v1/ws' });
  mountWebSocketRoutes(wss);

  const toolManager = new ToolManager({ sandboxMode: true });
  const discoveredTools = discoverTools();
  for (const tool of discoveredTools) {
    toolManager.register(tool);
  }
  logger.info('Tools registered', { count: discoveredTools.length });

  await startMcpHttpServer({ port: validatedConfig.mcpPort, toolManager, path: '/mcp' });

  httpServer.listen(validatedConfig.port, '0.0.0.0', () => {
    logger.info('Server started', {
      rest: `http://localhost:${validatedConfig.port}`,
      websocket: `ws://localhost:${validatedConfig.port}/v1/ws`,
      openapi: `http://localhost:${validatedConfig.port}/v1/openapi`,
      metrics: `http://localhost:${validatedConfig.port}/v1/metrics/metrics`,
      health: `http://localhost:${validatedConfig.port}/health`,
      ready: `http://localhost:${validatedConfig.port}/ready`,
    });
  });

  return {
    httpServer,
    wss,
    toolManager,
    config: validatedConfig,
  };
}

export async function startMcpStdio(config: ServerConfig): Promise<void> {
  const validatedConfig = validateConfig(config);
  const tenantManager = TenantManager.getInstance();
  if (!tenantManager.getTenant('default')) {
    tenantManager.createTenant({ id: 'default', profile: 'agent' });
  }

  try {
    await registerBuiltinCapabilities();
  } catch (error) {
    logger.error('Failed to register capabilities', error);
  }

  const toolManager = new ToolManager({ sandboxMode: true });
  const discoveredTools = discoverTools();
  for (const tool of discoveredTools) {
    toolManager.register(tool);
  }
  logger.info('Tools registered', { count: discoveredTools.length });

  await startMcpStdioServer({ port: validatedConfig.mcpPort, toolManager, path: '/mcp' });
}

export async function shutdown(context: ServerContext): Promise<void> {
  if (isShuttingDown) {
    logger.warn('Shutdown already in progress');
    return;
  }
  isShuttingDown = true;
  logger.info('Shutting down...');

  // Stop accepting new connections
  context.httpServer.close();
  context.wss.close();

  // Close all WebSocket connections
  for (const [ws] of wsClients) {
    ws.close(1001, 'Server shutting down');
  }
  wsClients.clear();

  // Wait for in-flight requests to complete (max 5s)
  const startWait = Date.now();
  while (activeRequests > 0 && Date.now() - startWait < SHUTDOWN_TIMEOUT_MS) {
    logger.info('Waiting for in-flight requests', { activeRequests, elapsed: Date.now() - startWait });
    await new Promise(r => setTimeout(r, 100));
  }

  if (activeRequests > 0) {
    logger.warn('Shutdown timeout reached, forcing close', { activeRequests });
  }

  // Flush persistence / WAL
  try {
    const { PersistenceManager } = await import('./persistence/PersistenceManager');
    const pm = PersistenceManager.getInstance();
    await pm.flush();
    logger.info('Persistence flushed');
  } catch (error) {
    logger.error('Failed to flush persistence', error);
  }

  await shutdownOtelMiddleware();
  await stopMcpServer();

  logger.info('Shutdown complete');
}

export function registerShutdownHandlers(context: ServerContext): void {
  const shutdownHandler = async (signal: string) => {
    logger.info(`Received ${signal}, initiating graceful shutdown`);
    await shutdown(context);
    process.exit(0);
  };

  process.on('SIGTERM', () => shutdownHandler('SIGTERM'));
  process.on('SIGINT', () => shutdownHandler('SIGINT'));
}

export { broadcastCognitiveEvents, broadcastToTenant };