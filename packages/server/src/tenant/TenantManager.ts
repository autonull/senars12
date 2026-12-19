import { TenantConfig, TenantState, TenantContext, TenantQuotas, DEFAULT_QUOTAS } from './types';

export class TenantManager {
  private tenants = new Map<string, TenantState>();
  private contexts = new Map<string, TenantContext>();

  createTenant(config: TenantConfig): TenantState {
    if (this.tenants.has(config.id)) {
      throw new Error(`Tenant ${config.id} already exists`);
    }

    const baseQuotas = DEFAULT_QUOTAS[config.profile];
    const quotas: TenantQuotas = { ...baseQuotas, ...config.quotas };
    const now = Date.now();

    const state: TenantState = {
      config: { ...config, quotas },
      createdAt: now,
      updatedAt: now,
      stats: {
        concepts: 0,
        episodes: 0,
        skills: 0,
        storageBytes: 0,
        activeSessions: 0,
        tokensPerCycle: 0
      }
    };

    this.tenants.set(config.id, state);
    this.contexts.set(config.id, {
      tenantId: config.id,
      quotas,
      namespacePrefix: `tenant:${config.id}:`
    });

    return state;
  }

  getTenant(id: string): TenantState | undefined {
    return this.tenants.get(id);
  }

  getContext(id: string): TenantContext | undefined {
    return this.contexts.get(id);
  }

  listTenants(): TenantState[] {
    return Array.from(this.tenants.values());
  }

  updateTenant(id: string, updates: Partial<TenantConfig>): TenantState {
    const tenant = this.tenants.get(id);
    if (!tenant) throw new Error(`Tenant ${id} not found`);

    if (updates.quotas) {
      tenant.config.quotas = { ...tenant.config.quotas, ...updates.quotas };
      const ctx = this.contexts.get(id);
      if (ctx) ctx.quotas = tenant.config.quotas;
    }
    if (updates.profile) {
      tenant.config.profile = updates.profile;
    }

    tenant.updatedAt = Date.now();
    return tenant;
  }

  deleteTenant(id: string): void {
    this.tenants.delete(id);
    this.contexts.delete(id);
  }

  recordUsage(tenantId: string, delta: Partial<TenantState['stats']>): void {
    const tenant = this.tenants.get(tenantId);
    if (!tenant) return;

    for (const [key, value] of Object.entries(delta)) {
      const k = key as keyof typeof tenant.stats;
      if (typeof tenant.stats[k] === 'number' && typeof value === 'number') {
        tenant.stats[k] = Math.max(0, tenant.stats[k] + value);
      }
    }
    tenant.updatedAt = Date.now();
  }

  checkQuota(tenantId: string, resource: keyof TenantQuotas, requested: number): boolean {
    const tenant = this.tenants.get(tenantId);
    if (!tenant) return false;
    
    // Map quota resource keys to stats keys
    const statKeyMap: Record<keyof TenantQuotas, keyof TenantState['stats']> = {
      maxConcepts: 'concepts',
      maxEpisodes: 'episodes',
      maxSkills: 'skills',
      maxTokensPerCycle: 'tokensPerCycle',
      maxConcurrentSessions: 'activeSessions',
      maxStorageBytes: 'storageBytes',
    };
    
    const statKey = statKeyMap[resource];
    const current = tenant.stats[statKey] ?? 0;
    const limit = tenant.config.quotas?.[resource] ?? 0;
    return current + requested <= limit;
  }

  getNamespacePrefix(tenantId: string): string {
    return this.contexts.get(tenantId)?.namespacePrefix || `tenant:${tenantId}:`;
  }

  isolateKey(tenantId: string, key: string): string {
    return this.getNamespacePrefix(tenantId) + key;
  }

  isolateKeys(tenantId: string, keys: string[]): string[] {
    const prefix = this.getNamespacePrefix(tenantId);
    return keys.map(k => prefix + k);
  }
}

export const tenantManager = new TenantManager();