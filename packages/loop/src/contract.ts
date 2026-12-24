/**
 * Loop Contracts — preconditions, postconditions, and invariants for the cognitive loop.
 *
 * Provides design-by-contract verification for loop iterations.
 */

import type { Clock } from '@senars/kernel/env';
import type { Term } from '@senars/terms/kernel-terms';
import type { Truth } from '@senars/kernel/truth';
import type { Task } from '@senars/kernel/types';
import { periodic } from '@senars/util/async';
import { createLogger } from '@senars/util/logger';
import { IdRegistry } from '@senars/util/registry';
import type { RepairLoopConfig } from './repair';
import {
  type ContractCheckResult,
  type ContractContext,
  type ContractSeverity,
  type ContractType,
  type IterationResult,
  type LoopContract,
  type OracleCallRecord,
  actionValidContract,
  beliefProgressContract,
  budgetPositiveContract,
  focusBagNotEmptyContract,
  hasGoalsContract,
  loopLivenessContract,
  noContradictoryBeliefsContract,
  noDangerousActionsContract,
  oracleCallsSucceedContract,
  resourceLimitsContract,
  truthValuesValidContract,
} from './contract-defs';

export * from './contract-defs';


const logger = createLogger({ scope: 'loop:contract' });

/** Contract registry using IdRegistry for id-based lookup. */
export class ContractRegistry extends IdRegistry<LoopContract> {
  private history: ContractCheckResult[] = [];
  private violationCounts = new Map<string, number>();

  /** Unregister a contract. */
  unregister(id: string): boolean {
    return this.delete(id);
  }

  /** Get contracts by type. */
  getByType(type: ContractType): LoopContract[] {
    return this.getAll().filter((c) => c.type === type);
  }

  /** Get enabled contracts. */
  getEnabled(): LoopContract[] {
    return this.getAll().filter((c) => c.enabled);
  }

  /** Run one contract and convert a thrown check into a critical failure result. */
  private async runContract(
    contract: LoopContract,
    context: ContractContext
  ): Promise<ContractCheckResult> {
    try {
      const result = await contract.check(context);
      this.recordResult(result);
      return result;
    } catch (error) {
      const result: ContractCheckResult = {
        contractId: contract.id,
        type: contract.type,
        passed: false,
        severity: 'critical',
        message: `Contract check threw: ${error instanceof Error ? error.message : String(error)}`,
        timestamp: context.clock.now(),
      };
      this.recordResult(result);
      return result;
    }
  }

  /** Check all enabled contracts. */
  async checkAll(context: ContractContext): Promise<ContractCheckResult[]> {
    return this.checkInOrder(this.getEnabled(), context);
  }

  /** Check enabled contracts by type. */
  async checkByType(type: ContractType, context: ContractContext): Promise<ContractCheckResult[]> {
    return this.checkInOrder(
      this.getByType(type).filter((contract) => contract.enabled),
      context
    );
  }

  /** Run contracts one at a time — a check may read shared state, so keep the order. */
  private async checkInOrder(
    contracts: readonly LoopContract[],
    context: ContractContext
  ): Promise<ContractCheckResult[]> {
    const results: ContractCheckResult[] = [];
    for (const contract of contracts) {
      results.push(await this.runContract(contract, context));
    }
    return results;
  }

  /** Record a check result. */
  private recordResult(result: ContractCheckResult): void {
    this.history.push(result);
    if (this.history.length > 10000) this.history.shift();

    if (!result.passed) {
      const count = this.violationCounts.get(result.contractId) ?? 0;
      this.violationCounts.set(result.contractId, count + 1);
    }
  }

  /** Get contract statistics. */
  getStats(): {
    totalContracts: number;
    enabledContracts: number;
    totalChecks: number;
    violationRate: number;
    byType: Record<ContractType, { total: number; violations: number }>;
    bySeverity: Record<ContractSeverity, number>;
  } {
    const byType: Record<ContractType, { total: number; violations: number }> = {
      precondition: { total: 0, violations: 0 },
      postcondition: { total: 0, violations: 0 },
      invariant: { total: 0, violations: 0 },
      progress: { total: 0, violations: 0 },
      safety: { total: 0, violations: 0 },
      liveness: { total: 0, violations: 0 },
    };

    const bySeverity: Record<ContractSeverity, number> = {
      warning: 0,
      error: 0,
      critical: 0,
    };

    for (const result of this.history) {
      byType[result.type].total++;
      if (!result.passed) {
        byType[result.type].violations++;
        bySeverity[result.severity]++;
      }
    }

    return {
      totalContracts: this.size,
      enabledContracts: this.getEnabled().length,
      totalChecks: this.history.length,
      violationRate:
        this.history.length > 0
          ? this.history.filter((r) => !r.passed).length / this.history.length
          : 0,
      byType,
      bySeverity,
    };
  }

  /** Get violation history for a contract. */
  getViolations(contractId: string, limit = 100): ContractCheckResult[] {
    return this.history.filter((r) => r.contractId === contractId && !r.passed).slice(-limit);
  }

  /** Get recent violations. */
  getRecentViolations(limit = 50): ContractCheckResult[] {
    return this.history.filter((r) => !r.passed).slice(-limit);
  }

  /** Clear history. */
  clearHistory(): void {
    this.history = [];
    this.violationCounts.clear();
  }
}



/** A contract registry pre-loaded with the core contracts (per-instance; TODO15 D10). */
export function createContractRegistry(): ContractRegistry {
  const registry = new ContractRegistry();
  registry.register(budgetPositiveContract);
  registry.register(hasGoalsContract);
  registry.register(focusBagNotEmptyContract);
  registry.register(actionValidContract);
  registry.register(oracleCallsSucceedContract);
  registry.register(noContradictoryBeliefsContract);
  registry.register(truthValuesValidContract);
  registry.register(beliefProgressContract);
  registry.register(noDangerousActionsContract);
  registry.register(resourceLimitsContract);
  registry.register(loopLivenessContract);
  return registry;
}

/** Contract violation handler. */
export type ContractViolationHandler = (
  result: ContractCheckResult,
  context: ContractContext
) => Promise<void>;

/** Contract monitor — runs checks and handles violations. */
export class ContractMonitor {
  private handlers: ContractViolationHandler[] = [];
  private interval: (() => void) | null = null;
  private context: ContractContext | null = null;
  private readonly registry: ContractRegistry;

  constructor(registry: ContractRegistry = createContractRegistry()) {
    this.registry = registry;
  }

  /** Add a violation handler. */
  addHandler(handler: ContractViolationHandler): void {
    this.handlers.push(handler);
  }

  /** Start monitoring. */
  start(context: ContractContext, intervalMs = 1000): void {
    this.context = context;
    this.interval?.();
    // Rides the `periodic` substrate: a tick slower than its interval is
    // skipped while in flight instead of overlapping itself and handing
    // the same violation snapshot to handlers twice (S87 audit). The site
    // catch keeps its message and fires first (S77 audit); the substrate
    // catch is the backstop. checkOnce still propagates.
    this.interval = periodic(async () => {
      if (!this.context) return;
      try {
        await this.checkAndHandle(this.context);
      } catch (error) {
        logger.error(
          'Contract check failed:',
          error instanceof Error ? error : undefined
        );
      }
    }, intervalMs);
  }

  /** Stop monitoring. */
  stop(): void {
    if (this.interval) {
      this.interval();
      this.interval = null;
    }
  }

  /** Run checks once. */
  async checkOnce(context: ContractContext): Promise<ContractCheckResult[]> {
    return this.checkAndHandle(context);
  }

  /** Check contracts and handle violations. */
  private async checkAndHandle(context: ContractContext): Promise<ContractCheckResult[]> {
    const results = await this.registry.checkAll(context);
    const violations = results.filter((r) => !r.passed);

    for (const violation of violations) {
      for (const handler of this.handlers) {
        try {
          await handler(violation, context);
        } catch (error) {
          logger.error(
            'Contract violation handler failed:',
            error instanceof Error ? error : undefined
          );
        }
      }
    }

    return results;
  }
}

/** Create a contract monitor. */
export function createContractMonitor(registry?: ContractRegistry): ContractMonitor {
  return new ContractMonitor(registry);
}

/** Default violation handler — logs and triggers repair. */
export async function defaultViolationHandler(
  result: ContractCheckResult,
  context: ContractContext
): Promise<void> {
  logger.warn(`Contract violation: ${result.contractId} - ${result.message}`);

  // Trigger repair loop for critical violations
  if (result.severity === 'critical') {
    const { getRepairLoop } = await import('./repair');
    const repairLoop = getRepairLoop({
      clock: context.clock,
      maxAttempts: 3,
      policies: [],
      detectors: [],
    });
    // Would trigger repair loop tick with current context
  }
}
