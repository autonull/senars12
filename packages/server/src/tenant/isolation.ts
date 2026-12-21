import { Context } from 'hono';
import { tenantManager } from './TenantManager';

export interface TenantIsolation {
  tenantId: string;
  namespacePrefix: string;
  isolateKey(key: string): string;
  isolateKeys(keys: string[]): string[];
  checkQuota(resource: keyof import('./types').TenantQuotas, requested: number): boolean;
  recordUsage(delta: Partial<import('./types').TenantState['stats']>): void;
}

/**
 * Get tenant isolation helpers from the Hono context.
 * Requires the tenant middleware to have run first.
 */
export function getTenantIsolation(c: Context): TenantIsolation {
  const tenant = c.get('tenant') as { tenantId: string } | undefined;
  if (!tenant) {
    throw new Error('Tenant context not found. Ensure tenant middleware runs first.');
  }
  
  const tenantId = tenant.tenantId;
  const prefix = tenantManager.getNamespacePrefix(tenantId);
  
  return {
    tenantId,
    namespacePrefix: prefix,
    isolateKey: (key: string) => prefix + key,
    isolateKeys: (keys: string[]) => keys.map(k => prefix + k),
    checkQuota: (resource, requested) => tenantManager.checkQuota(tenantId, resource, requested),
    recordUsage: (delta) => tenantManager.recordUsage(tenantId, delta),
  };
}

export const DEFAULT_TENANT_ID = 'default';

/** Resolve the tenant id for a request: context, then `x-tenant-id`, then `?tenant=`, then default. */
export function getTenantId(c: Context): string {
  const tenant = c.get('tenant') as { tenantId: string } | undefined;
  return tenant?.tenantId ?? c.req.header('x-tenant-id') ?? c.req.query('tenant') ?? DEFAULT_TENANT_ID;
}

/**
 * Tenant middleware: resolve and validate the tenant, then set it on the
 * context for `getTenantIsolation`. Unknown explicit tenants are rejected;
 * the implicit `default` tenant is created on demand (as in `startServer`),
 * so a bare `createApp` is usable without lifecycle setup.
 */
export function createTenantMiddleware() {
  return async (c: Context, next: () => Promise<void>) => {
    const tenantId = getTenantId(c);
    if (!tenantManager.getTenant(tenantId)) {
      if (tenantId !== DEFAULT_TENANT_ID) return c.json({ error: 'Tenant not found' }, 404);
      tenantManager.createTenant({ id: DEFAULT_TENANT_ID, profile: 'agent' });
    }
    c.set('tenant', { tenantId });
    await next();
  };
}

/**
 * Middleware to add tenant isolation helpers to context.
 * Runs after the main tenant middleware.
 */
export function createTenantIsolationMiddleware() {
  return async (c: Context, next: () => Promise<void>) => {
    const tenant = c.get('tenant') as { tenantId: string } | undefined;
    if (tenant) {
      const isolation = getTenantIsolation(c);
      c.set('tenantIsolation', isolation);
    }
    await next();
  };
}

/**
 * Helper to get the isolated key for a given key type.
 * Usage: getIsolatedKey(c, 'concept', 'my-concept')
 */
export function getIsolatedKey(c: Context, type: string, key: string): string {
  const isolation = getTenantIsolation(c);
  return isolation.isolateKey(`${type}:${key}`);
}

/**
 * Helper to get isolated keys for a given key type.
 * Usage: getIsolatedKeys(c, 'episode', ['ep1', 'ep2'])
 */
export function getIsolatedKeys(c: Context, type: string, keys: string[]): string[] {
  const isolation = getTenantIsolation(c);
  return isolation.isolateKeys(keys.map(k => `${type}:${k}`));
}