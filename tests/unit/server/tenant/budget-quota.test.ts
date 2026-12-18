import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { tenantManager } from '@senars/server/tenant/TenantManager';
import { mapTenantQuotasToBudget, getTenantGateRegistry, resetTenantGateRegistry, checkTenantBudget } from '@senars/server/tenant/budget-quota';

describe('Tenant Budget Quota Mapping', () => {
  let testTenantId: string;

  beforeEach(() => {
    testTenantId = `test-tenant-${Date.now()}`;
    tenantManager.createTenant({
      id: testTenantId,
      profile: 'user',
      quotas: {
        maxConcepts: 5000,
        maxEpisodes: 10000,
        maxSkills: 100,
        maxTokensPerCycle: 5000,
        maxConcurrentSessions: 5,
        maxStorageBytes: 1024 * 1024 * 50,
      },
    });
  });

  afterEach(() => {
    resetTenantGateRegistry(testTenantId);
    tenantManager.deleteTenant(testTenantId);
  });

  it('should map tenant quotas to reasoning budget', () => {
    const tenant = tenantManager.getTenant(testTenantId);
    if (!tenant) throw new Error('Tenant not created');
    
    const { reasoningBudget, budgetGateConfig } = mapTenantQuotasToBudget(tenant.config.quotas);
    
    expect(reasoningBudget).toBeDefined();
    expect(reasoningBudget.maxCycles).toBeGreaterThan(0);
    expect(reasoningBudget.maxDepth).toBeGreaterThan(0);
    expect(reasoningBudget.maxMemoryOps).toBeGreaterThan(0);
    expect(reasoningBudget.maxLMCalls).toBeGreaterThan(0);
    
    // Should be proportional to default quotas (50% of defaults)
    expect(reasoningBudget.maxCycles).toBeLessThanOrEqual(1000); // default maxCycles
    expect(reasoningBudget.maxDepth).toBeLessThanOrEqual(100);  // default maxDepth
    expect(reasoningBudget.maxMemoryOps).toBeLessThanOrEqual(10000); // default maxMemoryOps
    expect(reasoningBudget.maxLMCalls).toBeLessThanOrEqual(50); // default maxLMCalls
  });

  it('should create GateRegistry for tenant with budget config', () => {
    const registry = getTenantGateRegistry(testTenantId);
    
    expect(registry).toBeDefined();
    expect(registry.isInitialized()).toBe(true);
    
    const budgetGate = registry.getBudgetGate();
    const budget = budgetGate.getBudget();
    
    expect(budget.maxCycles).toBeGreaterThan(0);
    expect(budget.maxDepth).toBeGreaterThan(0);
  });

  it('should return same registry for same tenant', () => {
    const registry1 = getTenantGateRegistry(testTenantId);
    const registry2 = getTenantGateRegistry(testTenantId);
    
    expect(registry1).toBe(registry2);
  });

  it('should check tenant budget availability', () => {
    // Should have budget available for small operations
    expect(checkTenantBudget(testTenantId, 'nal-step', 1)).toBe(true);
    expect(checkTenantBudget(testTenantId, 'memory-op', 5)).toBe(true);
  });

  it('should scale budget with different tenant profiles', () => {
    // Create admin tenant with higher quotas
    const adminTenantId = `admin-tenant-${Date.now()}`;
    tenantManager.createTenant({
      id: adminTenantId,
      profile: 'admin',
      quotas: {
        maxConcepts: 100000,
        maxEpisodes: 500000,
        maxSkills: 10000,
        maxTokensPerCycle: 100000,
        maxConcurrentSessions: 100,
        maxStorageBytes: 1024 * 1024 * 1024,
      },
    });
    
    try {
      const userRegistry = getTenantGateRegistry(testTenantId);
      const adminRegistry = getTenantGateRegistry(adminTenantId);
      
      const userBudget = userRegistry.getBudgetGate().getBudget();
      const adminBudget = adminRegistry.getBudgetGate().getBudget();
      
      // Admin should have higher or equal budgets
      expect(adminBudget.maxCycles).toBeGreaterThanOrEqual(userBudget.maxCycles);
      expect(adminBudget.maxDepth).toBeGreaterThanOrEqual(userBudget.maxDepth);
      expect(adminBudget.maxMemoryOps).toBeGreaterThanOrEqual(userBudget.maxMemoryOps);
      expect(adminBudget.maxLMCalls).toBeGreaterThanOrEqual(userBudget.maxLMCalls);
    } finally {
      resetTenantGateRegistry(adminTenantId);
      tenantManager.deleteTenant(adminTenantId);
    }
  });

  it('should reset tenant gate registry', () => {
    const registry1 = getTenantGateRegistry(testTenantId);
    resetTenantGateRegistry(testTenantId);
    const registry2 = getTenantGateRegistry(testTenantId);
    
    expect(registry1).not.toBe(registry2);
  });
});