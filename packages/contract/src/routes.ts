import { z } from 'zod';
import {
  ChatMessageSchema,
  ChatChunkSchema,
  ToolResultSchema,
  TenantSchema,
  TenantConfigSchema,
  CognitiveStateSchema,
  PersistenceOptionsSchema,
  CheckpointMetadataSchema
} from './schemas';

const emptyQuery = z.object({});
const emptyHeaders = z.object({});

export const routes = {
  // Core
  health: {
    method: 'get' as const,
    path: '/health',
    query: emptyQuery,
    headers: emptyHeaders,
    response: z.object({ status: z.string(), timestamp: z.number() })
  },
  ready: {
    method: 'get' as const,
    path: '/ready',
    query: emptyQuery,
    headers: emptyHeaders,
    response: z.object({ status: z.string(), timestamp: z.number(), uptime: z.number() })
  },
  capabilities: {
    method: 'get' as const,
    path: '/v1/capabilities',
    query: emptyQuery,
    headers: emptyHeaders,
    response: z.object({ capabilities: z.array(z.object({})) })
  },

  // Chat
  chat: {
    method: 'post' as const,
    path: '/v1/chat',
    query: emptyQuery,
    headers: emptyHeaders,
    request: z.object({
      messages: z.array(ChatMessageSchema),
      tools: z.array(z.object({})).optional(),
      model: z.string().optional(),
      stream: z.boolean().optional()
    }),
    response: z.unknown()
  },

  // Tools
  toolExecute: {
    method: 'post' as const,
    path: '/v1/tool/:name',
    params: z.object({ name: z.string() }),
    query: emptyQuery,
    headers: emptyHeaders,
    request: z.record(z.string(), z.unknown()),
    response: z.object({ result: z.unknown(), args: z.unknown() })
  },

  // State
  stateSave: {
    method: 'post' as const,
    path: '/v1/state/save',
    query: emptyQuery,
    headers: emptyHeaders,
    request: z.unknown(),
    response: z.object({ state: z.unknown(), timestamp: z.number() })
  },
  stateLoad: {
    method: 'post' as const,
    path: '/v1/state/load',
    query: emptyQuery,
    headers: emptyHeaders,
    request: z.unknown(),
    response: z.object({ success: z.boolean() })
  },

  // Admin - Tenants
  tenantsList: {
    method: 'get' as const,
    path: '/v1/admin/tenants',
    query: emptyQuery,
    headers: emptyHeaders,
    response: z.object({ tenants: z.array(TenantSchema) })
  },
  tenantCreate: {
    method: 'post' as const,
    path: '/v1/admin/tenants',
    query: emptyQuery,
    headers: emptyHeaders,
    request: TenantConfigSchema,
    response: TenantSchema
  },
  tenantGet: {
    method: 'get' as const,
    path: '/v1/admin/tenants/:id',
    params: z.object({ id: z.string() }),
    query: emptyQuery,
    headers: emptyHeaders,
    response: TenantSchema.nullable()
  },
  tenantUpdate: {
    method: 'patch' as const,
    path: '/v1/admin/tenants/:id',
    params: z.object({ id: z.string() }),
    query: emptyQuery,
    headers: emptyHeaders,
    request: z.object({
      profile: z.enum(['agent', 'user', 'admin']).optional(),
      quotas: z.object({
        maxConcepts: z.number().positive().optional(),
        maxEpisodes: z.number().positive().optional(),
        maxSkills: z.number().positive().optional(),
        maxTokensPerCycle: z.number().positive().optional(),
        maxConcurrentSessions: z.number().positive().optional(),
        maxStorageBytes: z.number().positive().optional()
      }).optional()
    }),
    response: TenantSchema
  },
  tenantDelete: {
    method: 'delete' as const,
    path: '/v1/admin/tenants/:id',
    params: z.object({ id: z.string() }),
    query: emptyQuery,
    headers: emptyHeaders,
    response: z.object({ success: z.boolean() })
  },
  tenantContext: {
    method: 'get' as const,
    path: '/v1/admin/tenants/:id/context',
    params: z.object({ id: z.string() }),
    query: emptyQuery,
    headers: emptyHeaders,
    response: z.object({
      tenantId: z.string(),
      quotas: TenantConfigSchema.shape.quotas,
      namespacePrefix: z.string()
    }).nullable()
  },
  tenantStats: {
    method: 'get' as const,
    path: '/v1/admin/tenants/:id/stats',
    params: z.object({ id: z.string() }),
    query: emptyQuery,
    headers: emptyHeaders,
    response: z.object({
      stats: TenantSchema.shape.stats,
      quotas: TenantConfigSchema.shape.quotas,
      usagePercent: z.record(z.string(), z.number())
    }).nullable()
  },
  quotaCheck: {
    method: 'post' as const,
    path: '/v1/admin/tenants/quota/check',
    query: emptyQuery,
    headers: emptyHeaders,
    request: z.object({
      tenantId: z.string(),
      resource: z.enum(['maxConcepts', 'maxEpisodes', 'maxSkills', 'maxTokensPerCycle', 'maxConcurrentSessions', 'maxStorageBytes']),
      requested: z.number().positive()
    }),
    response: z.object({ allowed: z.boolean(), tenantId: z.string(), resource: z.string(), requested: z.number() })
  },

  // Persistence
  persistenceSave: {
    method: 'post' as const,
    path: '/v1/persistence/state/save',
    query: emptyQuery,
    headers: emptyHeaders,
    request: z.object({
      tenantId: z.string(),
      sessionId: z.string(),
      subsystems: z.record(z.string(), z.unknown()),
      incremental: z.boolean().optional(),
      sinceVersion: z.number().optional(),
      includeSubsystems: z.array(z.string()).optional()
    }),
    response: z.object({
      state: CognitiveStateSchema,
      metadata: CheckpointMetadataSchema
    })
  },
  persistenceLoad: {
    method: 'post' as const,
    path: '/v1/persistence/state/load',
    query: emptyQuery,
    headers: emptyHeaders,
    request: z.object({
      tenantId: z.string(),
      sessionId: z.string(),
      incremental: z.boolean().optional(),
      sinceVersion: z.number().optional(),
      includeSubsystems: z.array(z.string()).optional()
    }),
    response: z.object({ state: CognitiveStateSchema.nullable() })
  },
  persistenceCheckpoints: {
    method: 'get' as const,
    path: '/v1/persistence/state/checkpoints',
    query: z.object({ tenantId: z.string(), sessionId: z.string().optional() }),
    headers: emptyHeaders,
    response: z.object({ checkpoints: z.array(z.object({
      type: z.string(),
      version: z.number(),
      timestamp: z.number(),
      file: z.string()
    })) })
  },
  persistenceCheckpoint: {
    method: 'get' as const,
    path: '/v1/persistence/state/checkpoints/:version',
    params: z.object({ version: z.string() }),
    query: z.object({ tenantId: z.string(), sessionId: z.string().optional() }),
    headers: emptyHeaders,
    response: z.object({ state: z.unknown() }).nullable()
  },

  // Metrics
  metrics: {
    method: 'get' as const,
    path: '/v1/metrics/metrics',
    query: emptyQuery,
    headers: emptyHeaders,
    response: z.string()
  },
  metricsJson: {
    method: 'get' as const,
    path: '/v1/metrics/metrics.json',
    query: emptyQuery,
    headers: emptyHeaders,
    response: z.record(z.string(), z.unknown())
  },

  // OpenAPI
  openapiJson: {
    method: 'get' as const,
    path: '/v1/openapi/openapi.json',
    query: emptyQuery,
    headers: emptyHeaders,
    response: z.unknown()
  },
  openapiYaml: {
    method: 'get' as const,
    path: '/v1/openapi/openapi.yaml',
    query: emptyQuery,
    headers: emptyHeaders,
    response: z.string()
  },

  // Capability routes (minimal definitions - extend as needed)
  dialogueCapture: {
    method: 'post' as const,
    path: '/v1/dialogue/capture',
    query: emptyQuery,
    headers: emptyHeaders,
    request: z.unknown(),
    response: z.object({ turnId: z.string() })
  },
  narInitialize: {
    method: 'post' as const,
    path: '/v1/nar/initialize',
    query: emptyQuery,
    headers: emptyHeaders,
    request: z.unknown(),
    response: z.unknown()
  },
  kernelInitialize: {
    method: 'post' as const,
    path: '/v1/kernel/initialize',
    query: emptyQuery,
    headers: emptyHeaders,
    request: z.unknown(),
    response: z.unknown()
  },
  memoryInitialize: {
    method: 'post' as const,
    path: '/v1/memory/initialize',
    query: emptyQuery,
    headers: emptyHeaders,
    request: z.unknown(),
    response: z.unknown()
  },
  toolsInitialize: {
    method: 'post' as const,
    path: '/v1/tools/initialize',
    query: emptyQuery,
    headers: emptyHeaders,
    request: z.unknown(),
    response: z.object({ status: z.string() })
  },
  toolsExecute: {
    method: 'post' as const,
    path: '/v1/tools/execute',
    query: emptyQuery,
    headers: emptyHeaders,
    request: z.object({ name: z.string(), args: z.record(z.string(), z.unknown()) }),
    response: z.object({ success: z.boolean(), result: z.unknown().optional(), error: z.string().optional() })
  },
  economyInitialize: {
    method: 'post' as const,
    path: '/v1/economy/initialize',
    query: emptyQuery,
    headers: emptyHeaders,
    request: z.unknown(),
    response: z.unknown()
  },
  focusInitialize: {
    method: 'post' as const,
    path: '/v1/focus/initialize',
    query: emptyQuery,
    headers: emptyHeaders,
    request: z.unknown(),
    response: z.unknown()
  },
  federationArtifactsPin: {
    method: 'post' as const,
    path: '/v1/federation/artifacts/pin',
    query: emptyQuery,
    headers: emptyHeaders,
    request: z.object({ content: z.string(), metadata: z.record(z.string(), z.unknown()).optional() }),
    response: z.unknown()
  },
  imaginationTreadmillInitialize: {
    method: 'post' as const,
    path: '/v1/imagine/treadmill/initialize',
    query: emptyQuery,
    headers: emptyHeaders,
    request: z.unknown(),
    response: z.unknown()
  },
  lensesBuiltin: {
    method: 'get' as const,
    path: '/v1/lenses/builtin',
    query: emptyQuery,
    headers: emptyHeaders,
    response: z.unknown()
  },
  cortexInitialize: {
    method: 'post' as const,
    path: '/v1/cortex/initialize',
    query: emptyQuery,
    headers: emptyHeaders,
    request: z.unknown(),
    response: z.unknown()
  },
  replayTraceInitialize: {
    method: 'post' as const,
    path: '/v1/replay/trace/initialize',
    query: emptyQuery,
    headers: emptyHeaders,
    request: z.unknown(),
    response: z.unknown()
  },
  configLoad: {
    method: 'post' as const,
    path: '/v1/config/load',
    query: emptyQuery,
    headers: emptyHeaders,
    request: z.unknown(),
    response: z.unknown()
  }
} as const;

export type RouteDefinition = typeof routes[keyof typeof routes];

export function getRoute<R extends RouteDefinition>(name: keyof typeof routes): R {
  return routes[name] as R;
}