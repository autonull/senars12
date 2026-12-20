import { Hono } from 'hono';
import type { ServerConfig } from './config';

export interface HealthStatus {
  healthy: boolean;
  name: string;
  message?: string;
  details?: Record<string, unknown>;
  timestamp: number;
}

export interface CapabilityRoutes {
  mount(app: Hono): void;
  healthCheck?: () => Promise<HealthStatus>;
}

export { createServerApp } from './routes';
export { startServer, startMcpStdio, shutdown, registerShutdownHandlers, trackRequest, releaseRequest } from './lifecycle';
export { createApp, mountCoreRoutes, mountWebSocketRoutes, createWebSocketServer, createStudioRoutes, DEFAULT_STUDIO_DIST, broadcastCognitiveEvents as broadcastCognitiveEventsRoute, broadcastToTenant as broadcastToTenantRoute, wsClients, type WSClient } from './routes';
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
  createWsValidationMiddleware,
  validateWsMessage,
  IncomingFromClient,
  IncomingClientMessage,
  TransportManager,
  createTransport,
  type TransportConfig,
  type TransportEvent,
  type TransportEventType,
  type TransportEventHandler,
} from './middleware';
export { generateApiKey, validateApiKey, revokeApiKey, listApiKeys, cleanupExpiredKeys, type RotatedApiKey } from './middleware/apiKey';
export { startMcpHttpServer, startMcpStdioServer, stopMcpServer, createMcpServer, getMcpServer, type McpServerConfig } from './mcp';
export { TenantManager } from './tenant/TenantManager';
export {
  CURRENT_STATE_VERSION, createDefaultSubsystems,
  StateSerializer, createEmptyState, StateDeserializer,
  StateMigrator, stateMigrator, migrateState, getStateVersion,
  PersistenceManager, persistenceManager,
} from './persistence';
export { createLogger } from '@senars/util/logger';
export { validateConfig, loadConfigFromEnv, ServerConfigSchema, type ServerConfig } from './config';