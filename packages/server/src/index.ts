import { Hono } from 'hono';
import type { ServerConfig } from './config';

export interface CapabilityRoutes {
  mount(app: Hono): void;
}

export { createServerApp } from './routes';
export { startServer, startMcpStdio, shutdown, broadcastCognitiveEvents, broadcastToTenant } from './lifecycle';
export { createApp, mountCoreRoutes, mountWebSocketRoutes, broadcastCognitiveEvents as broadcastCognitiveEventsRoute, broadcastToTenant as broadcastToTenantRoute, wsClients, type WSClient } from './routes';
export { 
  createContractValidationMiddleware,
  createRateLimitMiddleware,
  createTenantRateLimitMiddleware,
  clearRateLimitStore,
  getRateLimitInfo,
  createOtelMiddleware,
  shutdownOtelMiddleware,
  createCorrelationIdMiddleware,
  createApiKeyMiddleware,
  createStructuredLoggingMiddleware,
  configureProductionLogging,
} from './middleware';
export { generateApiKey, validateApiKey, revokeApiKey, listApiKeys, cleanupExpiredKeys, type RotatedApiKey } from './middleware/apiKey';
export { startMcpHttpServer, startMcpStdioServer, stopMcpServer, createMcpServer, getMcpServer, type McpServerConfig } from './mcp';
export { TenantManager } from './tenant/TenantManager';
export { createLogger } from '@senars/util/logger';
export { validateConfig, loadConfigFromEnv, ServerConfigSchema, type ServerConfig } from './config';