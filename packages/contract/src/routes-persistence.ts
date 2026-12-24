import { z } from 'zod';
import {
  PersistenceSaveResponseSchema,
  PersistenceLoadResponseSchema,
  PersistenceCheckpointsResponseSchema,
  PersistenceCheckpointResponseSchema,
  MetricsTextResponseSchema,
  MetricsJsonResponseSchema,
  OpenAPIJsonResponseSchema,
  OpenAPIYamlResponseSchema,
} from './schemas';
import { emptyQuery, emptyHeaders } from './route-primitives';

export const persistenceRoutes = {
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
} as const;
