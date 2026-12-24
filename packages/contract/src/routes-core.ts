import { z } from 'zod';
import {
  ChatMessageSchema,
  CapabilitiesResponseSchema,
  ChatResponseSchema,
  ToolExecuteResponseSchema,
  StateSaveResponseSchema,
  StateLoadResponseSchema,
} from './schemas';
import { emptyQuery, emptyHeaders } from './route-primitives';

export const coreRoutes = {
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
} as const;
