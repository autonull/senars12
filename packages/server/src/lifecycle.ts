import { createServer as createHttpServer, Server } from 'http';
import { WebSocketServer } from 'ws';
import { getRequestListener } from '@hono/node-server';
import { createLogger } from '@senars/util/logger';
import { TenantManager } from './tenant/TenantManager';
import { createApp, mountCoreRoutes, mountWebSocketRoutes, broadcastCognitiveEvents, broadcastToTenant } from './routes';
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

  const httpServer = createHttpServer(getRequestListener(app.fetch));
  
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
  logger.info('Shutting down...');
  await shutdownOtelMiddleware();
  await stopMcpServer();
  context.httpServer.close();
  for (const [ws] of (await import('./routes')).wsClients) {
    ws.close();
  }
}

export { broadcastCognitiveEvents, broadcastToTenant };