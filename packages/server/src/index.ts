import { Hono } from 'hono';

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
} from './middleware';
export { generateApiKey, validateApiKey, revokeApiKey, listApiKeys, cleanupExpiredKeys, type RotatedApiKey } from './middleware/apiKey';
export { startMcpHttpServer, startMcpStdioServer, stopMcpServer, createMcpServer, getMcpServer, type McpServerConfig } from './mcp';
export { TenantManager } from './tenant/TenantManager';
export { createLogger } from '@senars/util/logger';