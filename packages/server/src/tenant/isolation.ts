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