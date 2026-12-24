import { z } from 'zod';
import {
  DialogueCaptureResponseSchema,
  InitializeResponseSchema,
  ToolExecuteResultSchema,
  ConfigLoadResponseSchema,
} from './schemas';
import { emptyQuery, emptyHeaders } from './route-primitives';

export const initializeRoutes = {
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
} as const;
