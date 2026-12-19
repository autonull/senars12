export interface TenantQuotas {
  maxConcepts: number;
  maxEpisodes: number;
  maxSkills: number;
  maxTokensPerCycle: number;
  maxConcurrentSessions: number;
  maxStorageBytes: number;
}

export interface TenantConfig {
  id: string;
  profile: 'agent' | 'user' | 'admin';
  quotas?: TenantQuotas;
}

export interface TenantState {
  config: TenantConfig;
  createdAt: number;
  updatedAt: number;
  stats: {
    concepts: number;
    episodes: number;
    skills: number;
    storageBytes: number;
    activeSessions: number;
    tokensPerCycle: number;
  };
}

export interface TenantContext {
  tenantId: string;
  quotas: TenantQuotas;
  namespacePrefix: string;
}

export const DEFAULT_QUOTAS: Record<'agent' | 'user' | 'admin', TenantQuotas> = {
  agent: {
    maxConcepts: 10000,
    maxEpisodes: 50000,
    maxSkills: 1000,
    maxTokensPerCycle: 10000,
    maxConcurrentSessions: 10,
    maxStorageBytes: 1024 * 1024 * 100
  },
  user: {
    maxConcepts: 5000,
    maxEpisodes: 10000,
    maxSkills: 100,
    maxTokensPerCycle: 5000,
    maxConcurrentSessions: 5,
    maxStorageBytes: 1024 * 1024 * 50
  },
  admin: {
    maxConcepts: 100000,
    maxEpisodes: 500000,
    maxSkills: 10000,
    maxTokensPerCycle: 100000,
    maxConcurrentSessions: 100,
    maxStorageBytes: 1024 * 1024 * 1024
  }
};