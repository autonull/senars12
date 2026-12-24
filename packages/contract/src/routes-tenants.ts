import { z } from 'zod';
import {
  TenantSchema,
  TenantConfigSchema,
  TenantContextResponseSchema,
  TenantStatsResponseSchema,
  QuotaCheckResponseSchema,
} from './schemas';
import { emptyQuery, emptyHeaders } from './route-primitives';

export const tenantRoutes = {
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
} as const;
