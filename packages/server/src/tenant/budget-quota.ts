import { createGateRegistry, type GateRegistry } from '@senars/governance/gates/GateRegistry';
import type { KernelBudgetGateConfig } from '@senars/governance/gates/KernelBudgetGate';
import type { ReasoningBudget } from '@senars/schemas/reasoning-budget';
import { tenantManager } from './TenantManager';
import type { TenantQuotas } from './types';

/**
 * Maps tenant quotas to NAR reasoning budget limits.
 * 
 * TenantQuotas -> ReasoningBudget mapping:
 * - maxTokensPerCycle -> maxCycles
 * - maxConcepts -> maxDepth (concept complexity limit)
 * - maxEpisodes -> maxMemoryOps (episode storage ops)
 * - maxSkills -> maxLMCalls (skill execution cost)
 * - maxConcurrentSessions -> not directly mapped (handled by tenant middleware)
 * - maxStorageBytes -> not directly mapped (handled by persistence layer)
 */

export interface TenantBudgetConfig {
  reasoningBudget: ReasoningBudget;
  budgetGateConfig: Partial<KernelBudgetGateConfig>;
}

export function mapTenantQuotasToBudget(quotas: TenantQuotas): TenantBudgetConfig {
  // Base limits from NAR defaults (matching createDefaultReasoningBudget in KernelBudgetGate)
  const baseBudget: ReasoningBudget = {
    maxCycles: 1000,
    maxDepth: 50,
    maxMemoryOps: 1000,
    maxLMCalls: 100,
    consumed: { cycles: 0, depth: 0, memoryOps: 0, llmCalls: 0 },
  };
  
  // Map tenant quotas to budget limits
  // Use proportional scaling: if tenant quota is 10% of default, budget is 10% of default
  const defaultQuotas = {
    maxConcepts: 10000,
    maxEpisodes: 50000,
    maxSkills: 1000,
    maxTokensPerCycle: 10000,
    maxConcurrentSessions: 10,
    maxStorageBytes: 1024 * 1024 * 100,
  };
  
  const scale = (quota: number, defaultQuota: number, defaultBudget: number): number => {
    if (defaultQuota === 0) return defaultBudget;
    return Math.max(1, Math.round((quota / defaultQuota) * defaultBudget));
  };
  
  const reasoningBudget: ReasoningBudget = {
    maxCycles: scale(quotas.maxTokensPerCycle, defaultQuotas.maxTokensPerCycle, baseBudget.maxCycles),
    maxDepth: scale(quotas.maxConcepts, defaultQuotas.maxConcepts, baseBudget.maxDepth),
    maxMemoryOps: scale(quotas.maxEpisodes, defaultQuotas.maxEpisodes, baseBudget.maxMemoryOps),
    maxLMCalls: scale(quotas.maxSkills, defaultQuotas.maxSkills, baseBudget.maxLMCalls),
    consumed: { cycles: 0, depth: 0, memoryOps: 0, llmCalls: 0 },
  };
  
  const budgetGateConfig: Partial<KernelBudgetGateConfig> = {
    defaultBudget: reasoningBudget,
    costTable: {
      'nal-step': 1,
      'lm-call': 10,
      'memory-op': 1,
      'derivation-depth': 1,
      'systemone-judgment': 5,
    },
  };
  
  return { reasoningBudget, budgetGateConfig };
}

const tenantGateRegistries = new Map<string, GateRegistry>();

/**
 * Get or create a GateRegistry for a tenant, initialized with budget limits from their quotas.
 */
export function getTenantGateRegistry(tenantId: string): GateRegistry {
  if (tenantGateRegistries.has(tenantId)) {
    return tenantGateRegistries.get(tenantId)!;
  }
  
  const tenant = tenantManager.getTenant(tenantId);
  if (!tenant) {
    throw new Error(`Tenant ${tenantId} not found`);
  }
  
  const { reasoningBudget, budgetGateConfig } = mapTenantQuotasToBudget(tenant.config.quotas!);
  
  const registry = createGateRegistry();
  registry.initialize({
    budgetConfig: budgetGateConfig,
    initialBudget: reasoningBudget,
  });
  
  tenantGateRegistries.set(tenantId, registry);
  return registry;
}

/**
 * Get the budget gate for a tenant.
 */
export function getTenantBudgetGate(tenantId: string): KernelBudgetGateConfig['defaultBudget'] {
  const registry = getTenantGateRegistry(tenantId);
  return registry.getBudgetGate().getBudget();
}

/**
 * Check if a tenant has budget available for an operation.
 */
export function checkTenantBudget(tenantId: string, operation: string, cost?: number): boolean {
  const registry = getTenantGateRegistry(tenantId);
  const budgetGate = registry.getBudgetGate();
  const budget = budgetGate.getBudget();
  
  // Check consumed cycles against maxCycles
  const budgetConsumed = budget.consumed?.cycles ?? 0;
  const operationCost = cost ?? 1;
  
  return budgetConsumed + operationCost <= budget.maxCycles;
}

/**
 * Reset a tenant's gate registry (for testing or reconfiguration).
 */
export function resetTenantGateRegistry(tenantId: string): void {
  tenantGateRegistries.delete(tenantId);
}

/**
 * Get all tenant gate registries.
 */
export function getAllTenantGateRegistries(): Map<string, GateRegistry> {
  return new Map(tenantGateRegistries);
}