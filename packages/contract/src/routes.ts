import { z } from 'zod';
import {
  ChatMessageSchema,
  ChatChunkSchema,
  ToolResultSchema,
  TenantSchema,
  TenantConfigSchema,
  CognitiveStateSchema,
  PersistenceOptionsSchema,
  CheckpointMetadataSchema,
  CapabilitiesResponseSchema,
  ChatResponseSchema,
  ToolExecuteResponseSchema,
  StateSaveResponseSchema,
  StateLoadResponseSchema,
  TenantContextResponseSchema,
  TenantStatsResponseSchema,
  QuotaCheckResponseSchema,
  PersistenceSaveResponseSchema,
  PersistenceLoadResponseSchema,
  PersistenceCheckpointsResponseSchema,
  PersistenceCheckpointResponseSchema,
  MetricsTextResponseSchema,
  MetricsJsonResponseSchema,
  OpenAPIJsonResponseSchema,
  OpenAPIYamlResponseSchema,
  DialogueCaptureResponseSchema,
  InitializeResponseSchema,
  ToolExecuteResultSchema,
  ConfigLoadResponseSchema
} from './schemas';
import {
  IncomingFromClient,
  IncomingFromServer,
  ChatUserMsg,
  ChatAgentStream,
  ChatAgentComplete,
  SyncRequest,
  StateSnapshot,
  CognitiveDelta,
  CognitiveEventsMsg,
  TelemetryMsg,
  LensListMsg,
  LensDefinedMsg,
  LensFieldsMsg,
  NodeHistoryMsg,
  LMStatusMsg,
  LMStatusRequest,
  LMSwitchMsg,
  ConfigSchemaMsg,
  ConfigSetMsg,
  LensSet,
  FocusSet,
  ObjectSetMsg,
  LensDefineMsg,
  NodeHistoryRequestMsg,
  ServerError,
  UiCommandMsg,
  ReasoningControlResponse,
  CycleStateMsg,
  CycleStepMsg,
  CyclePauseMsg,
  CycleResumeMsg,
  CycleRewindMsg,
  ReasoningSubmitMsg,
  ReasoningAskMsg,
  ReasoningStepMsg,
  ReasoningRunMsg,
  ReasoningAbortMsg,
  ReasoningRetractMsg,
  ReasoningReviseMsg,
  ReasoningAddGoalMsg,
  ReasoningAdjustBudgetMsg,
  ReasoningAdjustProviderMsg
} from '@senars/protocol';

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
    response: CapabilitiesResponseSchema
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
    response: ChatResponseSchema
  },

  // Tools
  toolExecute: {
    method: 'post' as const,
    path: '/v1/tool/:name',
    params: z.object({ name: z.string() }),
    query: emptyQuery,
    headers: emptyHeaders,
    request: z.record(z.string(), z.any()),
    response: ToolExecuteResponseSchema
  },

  // State
  stateSave: {
    method: 'post' as const,
    path: '/v1/state/save',
    query: emptyQuery,
    headers: emptyHeaders,
    request: z.object({}).passthrough(),
    response: StateSaveResponseSchema
  },
  stateLoad: {
    method: 'post' as const,
    path: '/v1/state/load',
    query: emptyQuery,
    headers: emptyHeaders,
    request: z.object({}).passthrough(),
    response: StateLoadResponseSchema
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
    response: TenantContextResponseSchema
  },
  tenantStats: {
    method: 'get' as const,
    path: '/v1/admin/tenants/:id/stats',
    params: z.object({ id: z.string() }),
    query: emptyQuery,
    headers: emptyHeaders,
    response: TenantStatsResponseSchema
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
    response: QuotaCheckResponseSchema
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
      subsystems: z.record(z.string(), z.any()),
      incremental: z.boolean().optional(),
      sinceVersion: z.number().optional(),
      includeSubsystems: z.array(z.string()).optional()
    }),
    response: PersistenceSaveResponseSchema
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
    response: PersistenceLoadResponseSchema
  },
  persistenceCheckpoints: {
    method: 'get' as const,
    path: '/v1/persistence/state/checkpoints',
    query: z.object({ tenantId: z.string(), sessionId: z.string().optional() }),
    headers: emptyHeaders,
    response: PersistenceCheckpointsResponseSchema
  },
  persistenceCheckpoint: {
    method: 'get' as const,
    path: '/v1/persistence/state/checkpoints/:version',
    params: z.object({ version: z.string() }),
    query: z.object({ tenantId: z.string(), sessionId: z.string().optional() }),
    headers: emptyHeaders,
    response: PersistenceCheckpointResponseSchema
  },

  // Metrics
  metrics: {
    method: 'get' as const,
    path: '/v1/metrics/metrics',
    query: emptyQuery,
    headers: emptyHeaders,
    response: MetricsTextResponseSchema
  },
  metricsJson: {
    method: 'get' as const,
    path: '/v1/metrics/metrics.json',
    query: emptyQuery,
    headers: emptyHeaders,
    response: MetricsJsonResponseSchema
  },

  // OpenAPI
  openapiJson: {
    method: 'get' as const,
    path: '/v1/openapi/openapi.json',
    query: emptyQuery,
    headers: emptyHeaders,
    response: OpenAPIJsonResponseSchema
  },
  openapiYaml: {
    method: 'get' as const,
    path: '/v1/openapi/openapi.yaml',
    query: emptyQuery,
    headers: emptyHeaders,
    response: OpenAPIYamlResponseSchema
  },

  // Capability routes (minimal definitions - extend as needed)
  dialogueCapture: {
    method: 'post' as const,
    path: '/v1/dialogue/capture',
    query: emptyQuery,
    headers: emptyHeaders,
    request: z.object({}).passthrough(),
    response: DialogueCaptureResponseSchema
  },
  narInitialize: {
    method: 'post' as const,
    path: '/v1/nar/initialize',
    query: emptyQuery,
    headers: emptyHeaders,
    request: z.object({}).passthrough(),
    response: InitializeResponseSchema
  },
  kernelInitialize: {
    method: 'post' as const,
    path: '/v1/kernel/initialize',
    query: emptyQuery,
    headers: emptyHeaders,
    request: z.object({}).passthrough(),
    response: InitializeResponseSchema
  },
  memoryInitialize: {
    method: 'post' as const,
    path: '/v1/memory/initialize',
    query: emptyQuery,
    headers: emptyHeaders,
    request: z.object({}).passthrough(),
    response: InitializeResponseSchema
  },
  toolsInitialize: {
    method: 'post' as const,
    path: '/v1/tools/initialize',
    query: emptyQuery,
    headers: emptyHeaders,
    request: z.object({}).passthrough(),
    response: InitializeResponseSchema
  },
  toolsExecute: {
    method: 'post' as const,
    path: '/v1/tools/execute',
    query: emptyQuery,
    headers: emptyHeaders,
    request: z.object({ name: z.string(), args: z.record(z.string(), z.any()) }),
    response: ToolExecuteResultSchema
  },
  economyInitialize: {
    method: 'post' as const,
    path: '/v1/economy/initialize',
    query: emptyQuery,
    headers: emptyHeaders,
    request: z.object({}).passthrough(),
    response: InitializeResponseSchema
  },
  focusInitialize: {
    method: 'post' as const,
    path: '/v1/focus/initialize',
    query: emptyQuery,
    headers: emptyHeaders,
    request: z.object({}).passthrough(),
    response: InitializeResponseSchema
  },
  federationArtifactsPin: {
    method: 'post' as const,
    path: '/v1/federation/artifacts/pin',
    query: emptyQuery,
    headers: emptyHeaders,
    request: z.object({ content: z.string(), metadata: z.record(z.string(), z.any()).optional() }),
    response: InitializeResponseSchema
  },
  imaginationTreadmillInitialize: {
    method: 'post' as const,
    path: '/v1/imagine/treadmill/initialize',
    query: emptyQuery,
    headers: emptyHeaders,
    request: z.object({}).passthrough(),
    response: InitializeResponseSchema
  },
  lensesBuiltin: {
    method: 'get' as const,
    path: '/v1/lenses/builtin',
    query: emptyQuery,
    headers: emptyHeaders,
    response: z.record(z.string(), z.any())
  },
  cortexInitialize: {
    method: 'post' as const,
    path: '/v1/cortex/initialize',
    query: emptyQuery,
    headers: emptyHeaders,
    request: z.object({}).passthrough(),
    response: InitializeResponseSchema
  },
  replayTraceInitialize: {
    method: 'post' as const,
    path: '/v1/replay/trace/initialize',
    query: emptyQuery,
    headers: emptyHeaders,
    request: z.object({}).passthrough(),
    response: InitializeResponseSchema
  },
  configLoad: {
    method: 'post' as const,
    path: '/v1/config/load',
    query: emptyQuery,
    headers: emptyHeaders,
    request: z.object({}).passthrough(),
    response: ConfigLoadResponseSchema
  },

  // WebSocket protocol message schemas (for validation and documentation)
  wsIncoming: {
    method: 'ws' as const,
    path: '/ws',
    query: emptyQuery,
    headers: emptyHeaders,
    request: IncomingFromClient,
    response: IncomingFromServer
  },
  wsChatUser: {
    method: 'ws' as const,
    path: '/ws',
    query: emptyQuery,
    headers: emptyHeaders,
    request: ChatUserMsg,
    response: z.union([ChatAgentStream, ChatAgentComplete])
  },
  wsSync: {
    method: 'ws' as const,
    path: '/ws',
    query: emptyQuery,
    headers: emptyHeaders,
    request: SyncRequest,
    response: StateSnapshot
  },
  wsCognitiveDelta: {
    method: 'ws' as const,
    path: '/ws',
    query: emptyQuery,
    headers: emptyHeaders,
    request: z.never(),
    response: CognitiveDelta
  },
  wsCognitiveEvents: {
    method: 'ws' as const,
    path: '/ws',
    query: emptyQuery,
    headers: emptyHeaders,
    request: z.never(),
    response: CognitiveEventsMsg
  },
  wsTelemetry: {
    method: 'ws' as const,
    path: '/ws',
    query: emptyQuery,
    headers: emptyHeaders,
    request: z.never(),
    response: TelemetryMsg
  },
  wsLensList: {
    method: 'ws' as const,
    path: '/ws',
    query: emptyQuery,
    headers: emptyHeaders,
    request: z.never(),
    response: LensListMsg
  },
  wsLensDefined: {
    method: 'ws' as const,
    path: '/ws',
    query: emptyQuery,
    headers: emptyHeaders,
    request: LensDefineMsg,
    response: LensDefinedMsg
  },
  wsLensFields: {
    method: 'ws' as const,
    path: '/ws',
    query: emptyQuery,
    headers: emptyHeaders,
    request: z.object({ type: z.literal('lens.fields'), lensId: z.string() }),
    response: LensFieldsMsg
  },
  wsNodeHistory: {
    method: 'ws' as const,
    path: '/ws',
    query: emptyQuery,
    headers: emptyHeaders,
    request: NodeHistoryRequestMsg,
    response: NodeHistoryMsg
  },
  wsLMStatus: {
    method: 'ws' as const,
    path: '/ws',
    query: emptyQuery,
    headers: emptyHeaders,
    request: LMStatusRequest,
    response: LMStatusMsg
  },
  wsLMSwitch: {
    method: 'ws' as const,
    path: '/ws',
    query: emptyQuery,
    headers: emptyHeaders,
    request: LMSwitchMsg,
    response: LMStatusMsg
  },
  wsConfigSchema: {
    method: 'ws' as const,
    path: '/ws',
    query: emptyQuery,
    headers: emptyHeaders,
    request: z.object({ type: z.literal('config.schema') }),
    response: ConfigSchemaMsg
  },
  wsConfigSet: {
    method: 'ws' as const,
    path: '/ws',
    query: emptyQuery,
    headers: emptyHeaders,
    request: ConfigSetMsg,
    response: ConfigSchemaMsg
  },
  wsLensSet: {
    method: 'ws' as const,
    path: '/ws',
    query: emptyQuery,
    headers: emptyHeaders,
    request: LensSet,
    response: z.object({ type: z.literal('lens.ack'), lensId: z.string() })
  },
  wsFocusSet: {
    method: 'ws' as const,
    path: '/ws',
    query: emptyQuery,
    headers: emptyHeaders,
    request: FocusSet,
    response: z.object({ type: z.literal('focus.ack'), term: z.string() })
  },
  wsObjectSet: {
    method: 'ws' as const,
    path: '/ws',
    query: emptyQuery,
    headers: emptyHeaders,
    request: ObjectSetMsg,
    response: z.object({ type: z.literal('object.ack'), objectId: z.string() })
  },
  wsReasoningSubmit: {
    method: 'ws' as const,
    path: '/ws',
    query: emptyQuery,
    headers: emptyHeaders,
    request: ReasoningSubmitMsg,
    response: ReasoningControlResponse
  },
  wsReasoningAsk: {
    method: 'ws' as const,
    path: '/ws',
    query: emptyQuery,
    headers: emptyHeaders,
    request: ReasoningAskMsg,
    response: ReasoningControlResponse
  },
  wsReasoningStep: {
    method: 'ws' as const,
    path: '/ws',
    query: emptyQuery,
    headers: emptyHeaders,
    request: ReasoningStepMsg,
    response: ReasoningControlResponse
  },
  wsReasoningRun: {
    method: 'ws' as const,
    path: '/ws',
    query: emptyQuery,
    headers: emptyHeaders,
    request: ReasoningRunMsg,
    response: ReasoningControlResponse
  },
  wsReasoningAbort: {
    method: 'ws' as const,
    path: '/ws',
    query: emptyQuery,
    headers: emptyHeaders,
    request: ReasoningAbortMsg,
    response: ReasoningControlResponse
  },
  wsReasoningRetract: {
    method: 'ws' as const,
    path: '/ws',
    query: emptyQuery,
    headers: emptyHeaders,
    request: ReasoningRetractMsg,
    response: ReasoningControlResponse
  },
  wsReasoningRevise: {
    method: 'ws' as const,
    path: '/ws',
    query: emptyQuery,
    headers: emptyHeaders,
    request: ReasoningReviseMsg,
    response: ReasoningControlResponse
  },
  wsReasoningAddGoal: {
    method: 'ws' as const,
    path: '/ws',
    query: emptyQuery,
    headers: emptyHeaders,
    request: ReasoningAddGoalMsg,
    response: ReasoningControlResponse
  },
  wsReasoningAdjustBudget: {
    method: 'ws' as const,
    path: '/ws',
    query: emptyQuery,
    headers: emptyHeaders,
    request: ReasoningAdjustBudgetMsg,
    response: ReasoningControlResponse
  },
  wsReasoningAdjustProvider: {
    method: 'ws' as const,
    path: '/ws',
    query: emptyQuery,
    headers: emptyHeaders,
    request: ReasoningAdjustProviderMsg,
    response: ReasoningControlResponse
  },
  wsCycleStep: {
    method: 'ws' as const,
    path: '/ws',
    query: emptyQuery,
    headers: emptyHeaders,
    request: CycleStepMsg,
    response: CycleStateMsg
  },
  wsCyclePause: {
    method: 'ws' as const,
    path: '/ws',
    query: emptyQuery,
    headers: emptyHeaders,
    request: CyclePauseMsg,
    response: CycleStateMsg
  },
  wsCycleResume: {
    method: 'ws' as const,
    path: '/ws',
    query: emptyQuery,
    headers: emptyHeaders,
    request: CycleResumeMsg,
    response: CycleStateMsg
  },
  wsCycleRewind: {
    method: 'ws' as const,
    path: '/ws',
    query: emptyQuery,
    headers: emptyHeaders,
    request: CycleRewindMsg,
    response: CycleStateMsg
  },
  wsServerError: {
    method: 'ws' as const,
    path: '/ws',
    query: emptyQuery,
    headers: emptyHeaders,
    request: z.never(),
    response: ServerError
  },
  wsUiCommand: {
    method: 'ws' as const,
    path: '/ws',
    query: emptyQuery,
    headers: emptyHeaders,
    request: z.never(),
    response: UiCommandMsg
  }
} as const;

export type RouteDefinition = typeof routes[keyof typeof routes];

export function getRoute<R extends RouteDefinition>(name: keyof typeof routes): R {
  return routes[name] as R;
}