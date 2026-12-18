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

export const routes = {
  // Core
  health: {
    method: 'get' as const,
    path: '/health',
    response: z.object({ status: z.string(), timestamp: z.number() })
  },
  ready: {
    method: 'get' as const,
    path: '/ready',
    response: z.object({ status: z.string(), timestamp: z.number(), uptime: z.number() })
  },
  capabilities: {
    method: 'get' as const,
    path: '/v1/capabilities',
    response: z.object({ capabilities: z.array(z.object({})) })
  },

  // Chat
  chat: {
    method: 'post' as const,
    path: '/v1/chat',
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
    request: z.record(z.unknown()),
    response: z.object({ result: z.unknown(), args: z.unknown() })
  },

  // State
  stateSave: {
    method: 'post' as const,
    path: '/v1/state/save',
    request: z.unknown(),
    response: z.object({ state: z.unknown(), timestamp: z.number() })
  },
  stateLoad: {
    method: 'post' as const,
    path: '/v1/state/load',
    request: z.unknown(),
    response: z.object({ success: z.boolean() })
  },

  // Admin - Tenants
  tenantsList: {
    method: 'get' as const,
    path: '/v1/admin/tenants',
    response: z.object({ tenants: z.array(TenantSchema) })
  },
  tenantCreate: {
    method: 'post' as const,
    path: '/v1/admin/tenants',
    request: TenantConfigSchema,
    response: TenantSchema
  },
  tenantGet: {
    method: 'get' as const,
    path: '/v1/admin/tenants/:id',
    params: z.object({ id: z.string() }),
    response: TenantSchema.nullable()
  },
  tenantUpdate: {
    method: 'patch' as const,
    path: '/v1/admin/tenants/:id',
    params: z.object({ id: z.string() }),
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
    response: z.object({ success: z.boolean() })
  },
  tenantContext: {
    method: 'get' as const,
    path: '/v1/admin/tenants/:id/context',
    params: z.object({ id: z.string() }),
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
    response: z.object({
      stats: TenantSchema.shape.stats,
      quotas: TenantConfigSchema.shape.quotas,
      usagePercent: z.record(z.number())
    }).nullable()
  },
  quotaCheck: {
    method: 'post' as const,
    path: '/v1/admin/tenants/quota/check',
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
    request: z.object({
      tenantId: z.string(),
      sessionId: z.string(),
      subsystems: z.record(z.unknown()),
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
    response: z.object({ state: z.unknown() }).nullable()
  },

  // Metrics
  metrics: {
    method: 'get' as const,
    path: '/v1/metrics/metrics',
    response: z.string()
  },
  metricsJson: {
    method: 'get' as const,
    path: '/v1/metrics/metrics.json',
    response: z.record(z.unknown())
  },

  // OpenAPI
  openapiJson: {
    method: 'get' as const,
    path: '/v1/openapi/openapi.json',
    response: z.unknown()
  },
  openapiYaml: {
    method: 'get' as const,
    path: '/v1/openapi/openapi.yaml',
    response: z.string()
  },

  // Capability routes (minimal definitions - extend as needed)
  dialogueCapture: {
    method: 'post' as const,
    path: '/v1/dialogue/capture',
    request: z.unknown(),
    response: z.object({ turnId: z.string() })
  },
  narInitialize: {
    method: 'post' as const,
    path: '/v1/nar/initialize',
    request: z.unknown(),
    response: z.unknown()
  },
  kernelInitialize: {
    method: 'post' as const,
    path: '/v1/kernel/initialize',
    request: z.unknown(),
    response: z.unknown()
  },
  memoryInitialize: {
    method: 'post' as const,
    path: '/v1/memory/initialize',
    request: z.unknown(),
    response: z.unknown()
  },
  toolsInitialize: {
    method: 'post' as const,
    path: '/v1/tools/initialize',
    request: z.unknown(),
    response: z.object({ status: z.string() })
  },
  toolsExecute: {
    method: 'post' as const,
    path: '/v1/tools/execute',
    request: z.object({ name: z.string(), args: z.record(z.unknown()) }),
    response: z.object({ success: z.boolean(), result: z.unknown().optional(), error: z.string().optional() })
  },
  economyInitialize: {
    method: 'post' as const,
    path: '/v1/economy/initialize',
    request: z.unknown(),
    response: z.unknown()
  },
  focusInitialize: {
    method: 'post' as const,
    path: '/v1/focus/initialize',
    request: z.unknown(),
    response: z.unknown()
  },
  federationArtifactsPin: {
    method: 'post' as const,
    path: '/v1/federation/artifacts/pin',
    request: z.object({ content: z.string(), metadata: z.record(z.unknown()).optional() }),
    response: z.unknown()
  },
  imaginationTreadmillInitialize: {
    method: 'post' as const,
    path: '/v1/imagine/treadmill/initialize',
    request: z.unknown(),
    response: z.unknown()
  },
  lensesBuiltin: {
    method: 'get' as const,
    path: '/v1/lenses/builtin',
    response: z.unknown()
  },
  cortexInitialize: {
    method: 'post' as const,
    path: '/v1/cortex/initialize',
    request: z.unknown(),
    response: z.unknown()
  },
  replayTraceInitialize: {
    method: 'post' as const,
    path: '/v1/replay/trace/initialize',
    request: z.unknown(),
    response: z.unknown()
  },
  configLoad: {
    method: 'post' as const,
    path: '/v1/config/load',
    request: z.unknown(),
    response: z.unknown()
  }
} as const;

export type RouteDefinition = typeof routes[keyof typeof routes];

export function getRoute<R extends RouteDefinition>(name: keyof typeof routes): R {
  return routes[name] as R;
}