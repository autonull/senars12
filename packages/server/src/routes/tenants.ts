import { Hono } from 'hono';
import { z } from 'zod';
import type { CapabilityRoutes, HealthStatus } from '../index';
import { tenantManager } from '../tenant/TenantManager';
import { TenantConfig, TenantQuotas, DEFAULT_QUOTAS } from '../tenant/types';

const tenantConfigSchema = z.object({
  id: z.string().min(1),
  profile: z.enum(['agent', 'user', 'admin']).default('agent'),
  quotas: z.object({
    maxConcepts: z.number().positive().default(10000),
    maxEpisodes: z.number().positive().default(50000),
    maxSkills: z.number().positive().default(1000),
    maxTokensPerCycle: z.number().positive().default(10000),
    maxConcurrentSessions: z.number().positive().default(10),
    maxStorageBytes: z.number().positive().default(104857600)
  }).optional()
});

const updateTenantSchema = z.object({
  profile: z.enum(['agent', 'user', 'admin']).optional(),
  quotas: z.object({
    maxConcepts: z.number().positive().optional(),
    maxEpisodes: z.number().positive().optional(),
    maxSkills: z.number().positive().optional(),
    maxTokensPerCycle: z.number().positive().optional(),
    maxConcurrentSessions: z.number().positive().optional(),
    maxStorageBytes: z.number().positive().optional()
  }).optional()
});

const quotaCheckSchema = z.object({
  tenantId: z.string(),
  resource: z.enum(['maxConcepts', 'maxEpisodes', 'maxSkills', 'maxTokensPerCycle', 'maxConcurrentSessions', 'maxStorageBytes']),
  requested: z.number().positive()
});

export function createTenantRoutes(): CapabilityRoutes {
  return {
    async healthCheck(): Promise<HealthStatus> {
      return {
        healthy: true,
        name: 'tenants',
        message: 'Capability operational',
        timestamp: Date.now(),
      };
    },

    mount(app: Hono) {
      const tenants = new Hono<{ Variables: { tenant?: any; validatedBody?: unknown } }>();

      tenants.get('/', async (c) => {
        const all = tenantManager.listTenants();
        return c.json({ tenants: all });
      });

      tenants.post('/', async (c) => {
        const config = tenantConfigSchema.parse(await c.req.json());
        // Apply default quotas based on profile
        const profile = config.profile ?? 'agent';
        const defaults = DEFAULT_QUOTAS[profile];
        const quotas = { ...defaults, ...config.quotas };
        try {
          const tenant = tenantManager.createTenant({ ...config, quotas });
          return c.json(tenant, 201);
        } catch (error) {
          return c.json({ error: error instanceof Error ? error.message : 'Failed to create tenant' }, 400);
        }
      });

      tenants.get('/:id', async (c) => {
        const id = c.req.param('id');
        const tenant = tenantManager.getTenant(id);
        if (!tenant) return c.json({ error: 'Tenant not found' }, 404);
        return c.json(tenant);
      });

      tenants.get('/:id/context', async (c) => {
        const id = c.req.param('id');
        const context = tenantManager.getContext(id);
        if (!context) return c.json({ error: 'Tenant not found' }, 404);
        return c.json(context);
      });

      tenants.patch('/:id', async (c) => {
        const id = c.req.param('id');
        // Use validated body from middleware if available
        const validatedBody = c.var.validatedBody as Partial<TenantConfig> | undefined;
        const body = validatedBody ?? await c.req.json().catch(() => ({})) as Partial<TenantConfig>;
        try {
          const tenant = tenantManager.updateTenant(id, body);
          return c.json(tenant);
        } catch (error) {
          return c.json({ error: error instanceof Error ? error.message : 'Failed to update tenant' }, 400);
        }
      });

      tenants.delete('/:id', async (c) => {
        const id = c.req.param('id');
        const tenant = tenantManager.getTenant(id);
        if (!tenant) return c.json({ error: 'Tenant not found' }, 404);
        tenantManager.deleteTenant(id);
        return c.json({ success: true });
      });

      tenants.post('/:id/usage', async (c) => {
        const id = c.req.param('id');
        const delta = await c.req.json();
        tenantManager.recordUsage(id, delta);
        const tenant = tenantManager.getTenant(id);
        return c.json({ tenant });
      });

      tenants.post('/quota/check', async (c) => {
        const { tenantId, resource, requested } = quotaCheckSchema.parse(await c.req.json());
        const allowed = tenantManager.checkQuota(tenantId, resource, requested);
        return c.json({ allowed, tenantId, resource, requested });
      });

      tenants.get('/:id/stats', async (c) => {
        const id = c.req.param('id');
        const tenant = tenantManager.getTenant(id);
        if (!tenant) return c.json({ error: 'Tenant not found' }, 404);
        const quotas = tenant.config.quotas!;
        return c.json({
          stats: tenant.stats,
          quotas,
          usagePercent: {
            concepts: (tenant.stats.concepts / quotas.maxConcepts) * 100,
            episodes: (tenant.stats.episodes / quotas.maxEpisodes) * 100,
            skills: (tenant.stats.skills / quotas.maxSkills) * 100,
            storage: (tenant.stats.storageBytes / quotas.maxStorageBytes) * 100
          }
        });
      });

      app.route('/v1/admin/tenants', tenants);
    }
  };
}