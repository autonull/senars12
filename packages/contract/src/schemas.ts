import { z } from 'zod';

export const ChatMessageSchema = z.object({
  role: z.enum(['user', 'assistant', 'system', 'tool']),
  content: z.string(),
  toolCallId: z.string().optional(),
  toolCalls: z.array(z.object({
    id: z.string(),
    type: z.literal('function'),
    function: z.object({
      name: z.string(),
      arguments: z.string()
    })
  })).optional()
});

export const ChatChunkSchema = z.object({
  type: z.enum(['content', 'tool_call', 'tool_result', 'done', 'error']),
  delta: z.string().optional(),
  toolCall: z.object({
    id: z.string(),
    type: z.literal('function'),
    function: z.object({
      name: z.string(),
      arguments: z.string()
    })
  }).optional(),
  toolResult: z.object({
    toolCallId: z.string(),
    name: z.string(),
    result: z.unknown(),
    error: z.string().optional()
  }).optional(),
  error: z.string().optional()
});

export const ToolResultSchema = z.object({
  toolCallId: z.string(),
  name: z.string(),
  result: z.unknown(),
  error: z.string().optional()
});

export const TenantConfigSchema = z.object({
  id: z.string(),
  profile: z.enum(['agent', 'user', 'admin']),
  quotas: z.object({
    maxConcepts: z.number().positive(),
    maxEpisodes: z.number().positive(),
    maxSkills: z.number().positive(),
    maxTokensPerCycle: z.number().positive(),
    maxConcurrentSessions: z.number().positive(),
    maxStorageBytes: z.number().positive()
  })
});

export const TenantSchema = z.object({
  config: TenantConfigSchema,
  createdAt: z.number(),
  updatedAt: z.number(),
  stats: z.object({
    concepts: z.number(),
    episodes: z.number(),
    skills: z.number(),
    storageBytes: z.number()
  })
});

export const CognitiveStateSchema = z.object({
  version: z.number(),
  timestamp: z.number(),
  tenantId: z.string(),
  sessionId: z.string(),
  subsystems: z.object({
    concepts: z.array(z.unknown()),
    episodes: z.array(z.unknown()),
    beliefs: z.array(z.unknown()),
    skills: z.array(z.unknown()),
    drives: z.unknown(),
    rlfp: z.unknown(),
    schemas: z.unknown(),
    capabilities: z.unknown(),
    dialogue: z.unknown(),
    focus: z.unknown(),
    economy: z.unknown(),
    kernel: z.unknown()
  }),
  metadata: z.object({
    savedAt: z.number(),
    clientVersion: z.string(),
    serverVersion: z.string(),
    checksum: z.string()
  })
});

export const PersistenceOptionsSchema = z.object({
  incremental: z.boolean().optional(),
  sinceVersion: z.number().optional(),
  includeSubsystems: z.array(z.string()).optional(),
  compression: z.boolean().optional()
});

export const CheckpointMetadataSchema = z.object({
  version: z.number(),
  timestamp: z.number(),
  tenantId: z.string(),
  sessionId: z.string(),
  size: z.number(),
  subsystems: z.array(z.string()),
  incremental: z.boolean(),
  parentVersion: z.number().optional()
});

export const CapabilitySchema = z.object({});

export const CapabilitiesResponseSchema = z.object({
  capabilities: z.array(CapabilitySchema)
});

export const ChatResponseSchema = z.object({
  response: z.string()
});

export const ToolExecuteResponseSchema = z.object({
  result: z.string(),
  args: z.record(z.string(), z.unknown())
});

export const StateSaveResponseSchema = z.object({
  state: z.record(z.string(), z.unknown()),
  timestamp: z.number()
});

export const StateLoadResponseSchema = z.object({
  success: z.boolean()
});

export const TenantContextResponseSchema = z.object({
  tenantId: z.string(),
  quotas: TenantConfigSchema.shape.quotas,
  namespacePrefix: z.string()
}).nullable();

export const TenantStatsResponseSchema = z.object({
  stats: TenantSchema.shape.stats,
  quotas: TenantConfigSchema.shape.quotas,
  usagePercent: z.record(z.string(), z.number())
}).nullable();

export const QuotaCheckResponseSchema = z.object({
  allowed: z.boolean(),
  tenantId: z.string(),
  resource: z.string(),
  requested: z.number()
});

export const PersistenceSaveResponseSchema = z.object({
  state: CognitiveStateSchema,
  metadata: CheckpointMetadataSchema
});

export const PersistenceLoadResponseSchema = z.object({
  state: CognitiveStateSchema.nullable()
});

export const PersistenceCheckpointsResponseSchema = z.object({
  checkpoints: z.array(z.object({
    type: z.string(),
    version: z.number(),
    timestamp: z.number(),
    file: z.string()
  }))
});

export const PersistenceCheckpointResponseSchema = z.object({
  state: z.record(z.string(), z.unknown())
}).nullable();

export const MetricsTextResponseSchema = z.string();

export const MetricsJsonResponseSchema = z.record(z.string(), z.unknown());

export const OpenAPIJsonResponseSchema = z.record(z.string(), z.unknown());

export const OpenAPIYamlResponseSchema = z.string();

export const DialogueCaptureResponseSchema = z.object({
  turnId: z.string()
});

export const InitializeResponseSchema = z.object({
  status: z.string()
});

export const ToolExecuteResultSchema = z.object({
  success: z.boolean(),
  result: z.unknown().optional(),
  error: z.string().optional()
});

export const ConfigLoadResponseSchema = z.record(z.string(), z.unknown());

export const ClientConfigSchema = z.object({
  url: z.string().url(),
  apiKey: z.string(),
  tenantId: z.string().optional(),
  sessionId: z.string().optional(),
  timeout: z.number().positive().optional()
});

export type ChatMessage = z.infer<typeof ChatMessageSchema>;
export type ChatChunk = z.infer<typeof ChatChunkSchema>;
export type ToolResult = z.infer<typeof ToolResultSchema>;
export type TenantConfig = z.infer<typeof TenantConfigSchema>;
export type Tenant = z.infer<typeof TenantSchema>;
export type CognitiveState = z.infer<typeof CognitiveStateSchema>;
export type PersistenceOptions = z.infer<typeof PersistenceOptionsSchema>;
export type CheckpointMetadata = z.infer<typeof CheckpointMetadataSchema>;
export type ClientConfig = z.infer<typeof ClientConfigSchema>;