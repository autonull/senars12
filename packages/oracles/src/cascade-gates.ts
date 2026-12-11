/**
 * Cascade Gates Oracle — wraps groundedness gate, trace grader, wake gate, and
 * resource gate through the oracle seam.
 */

import type { AgentTrace, EgressVerdict } from '@senars/types/cognitive';
import type { BudgetResource } from '@senars/budget/budget';
import { SenarsError } from '@senars/errors/senars-error';
import type { KernelBudgetGate } from '@senars/governance/gates/KernelBudgetGate';
import type { ContrastiveMemory } from '@senars/lm/system-one/contrastive';
import { createGroundednessGate } from '@senars/lm/system-one/groundedness-gate';
import {
  chargeJudgment,
  type JudgmentBudgetVerdict,
  type ResourceCost,
} from '@senars/lm/system-one/resource-gate';
import { createTraceGrader, type TraceGradeResult } from '@senars/lm/system-one/trace-grader';
import type { EmbeddingCache, JudgmentManifold, ReasoningBudget } from '@senars/lm/system-one/types';
import { createWakeGate, type WakeVerdict } from '@senars/lm/system-one/wake-gate';
import type {OracleConfig, OracleInput, OracleRegistry} from './oracle';
import { PinnedOracle } from './pinned';
import type { OraclePinStore } from './pins';

/** Input for groundedness check. */
export interface GroundednessCheckInput extends OracleInput {
  operation: 'cascade.groundedness';
  args: [narration: string, correlationId: string];
}

/** Input for trace grading. */
export interface TraceGradeInput extends OracleInput {
  operation: 'cascade.traceGrade';
  args: [trace: AgentTrace];
}

/** Input for wake gate. */
export interface WakeGateInput extends OracleInput {
  operation: 'cascade.wakeGate';
  args: [sleepNote: string, hint?: { userInput?: boolean }];
}

/** Input for resource charging. */
export interface ResourceChargeInput extends OracleInput {
  operation: 'cascade.resourceCharge';
  args: [scopeId: string, cost: ResourceCost];
}

/** Cascade Gates Oracle configuration. */
export interface CascadeGatesOracleConfig extends OracleConfig {
  operation:
    | 'cascade.groundedness'
    | 'cascade.traceGrade'
    | 'cascade.wakeGate'
    | 'cascade.resourceCharge';
  manifold: JudgmentManifold;
  embeddingCache: EmbeddingCache;
  budgetGate?: KernelBudgetGate;
  budget?: ReasoningBudget;
  getContrastive?: (correlationId: string) => ContrastiveMemory;
  groundednessThreshold?: number;
  wakeThreshold?: number;
  notYetThreshold?: number;
}

/** Union of all possible return types for cascade gates. */
export type CascadeGatesResult =
  | EgressVerdict
  | TraceGradeResult
  | WakeVerdict
  | JudgmentBudgetVerdict;

/** Call input for the CascadeGates oracle. */
export type CascadeGatesInput =
  | GroundednessCheckInput
  | TraceGradeInput
  | WakeGateInput
  | ResourceChargeInput;

/** Cascade Gates Oracle implementation. */
export class CascadeGatesOracle extends PinnedOracle<CascadeGatesInput, CascadeGatesResult> {
  public readonly operation: CascadeGatesOracleConfig['operation'];
  public readonly provider: string;
  public readonly version?: string;
  public readonly budgetResource?: BudgetResource;

  private manifold: JudgmentManifold;
  private embeddingCache: EmbeddingCache;
  private budgetGate?: KernelBudgetGate;
  private budget?: ReasoningBudget;
  private getContrastive?: CascadeGatesOracleConfig['getContrastive'];
  private groundednessThreshold?: number;
  private wakeThreshold?: number;
  private notYetThreshold?: number;

  private groundednessGate: ReturnType<typeof createGroundednessGate> | null = null;
  private traceGrader: ReturnType<typeof createTraceGrader> | null = null;
  private wakeGate: ReturnType<typeof createWakeGate> | null = null;

  constructor(config: CascadeGatesOracleConfig) {
    super();
    this.operation = config.operation;
    this.provider = config.provider;
    this.version = config.version;
    this.budgetResource = config.budgetResource;
    this.defaultBudgetSlice = config.budgetSlice;
    this.manifold = config.manifold;
    this.embeddingCache = config.embeddingCache;
    this.budgetGate = config.budgetGate;
    this.budget = config.budget;
    this.getContrastive = config.getContrastive;
    this.groundednessThreshold = config.groundednessThreshold;
    this.wakeThreshold = config.wakeThreshold;
    this.notYetThreshold = config.notYetThreshold;

    this.initializeGates();
  }

  private initializeGates(): void {
    this.groundednessGate = createGroundednessGate({
      manifold: this.manifold,
      embeddingCache: this.embeddingCache,
      threshold: this.groundednessThreshold,
      getContrastive: this.getContrastive,
    });

    this.traceGrader = createTraceGrader({
      manifold: this.manifold,
      embeddingCache: this.embeddingCache,
      budget: this.budget,
      getContrastive: this.getContrastive,
    });

    this.wakeGate = createWakeGate({
      manifold: this.manifold,
      embeddingCache: this.embeddingCache,
      budget: this.budget,
      wakeThreshold: this.wakeThreshold,
      notYetThreshold: this.notYetThreshold,
    });
  }

  protected async execute(input: CascadeGatesInput): Promise<CascadeGatesResult> {
    switch (this.operation) {
      case 'cascade.groundedness': {
        const args = input.args as [string, string, (string | undefined)?];
        const [narration, correlationId, support] = args;
        if (!this.groundednessGate)
          throw new SenarsError('Groundedness gate not initialized', 'OPERATION_ERROR', {
            operation: 'cascade.groundedness',
            correlationId,
          });
        return this.groundednessGate(narration, correlationId, support);
      }

      case 'cascade.traceGrade': {
        const args = input.args as [import('@senars/types/cognitive').AgentTrace];
        const [trace] = args;
        if (!this.traceGrader)
          throw new SenarsError('Trace grader not initialized', 'OPERATION_ERROR', {
            operation: 'cascade.traceGrade',
            traceCorrelationId: trace?.correlationId,
          });
        return this.traceGrader(trace);
      }

      case 'cascade.wakeGate': {
        const args = input.args as [string, { userInput?: boolean }?];
        const [sleepNote, hint] = args;
        if (!this.wakeGate)
          throw new SenarsError('Wake gate not initialized', 'OPERATION_ERROR', {
            operation: 'cascade.wakeGate',
            sleepNoteLength: sleepNote.length,
          });
        return this.wakeGate(sleepNote, hint);
      }

      case 'cascade.resourceCharge': {
        const args = input.args as [string, import('@senars/lm/system-one/types').ResourceCost];
        const [scopeId, cost] = args;
        if (!this.budgetGate)
          throw new SenarsError('Budget gate not configured', 'CONFIGURATION_ERROR', {
            operation: 'cascade.resourceCharge',
            scopeId,
          });
        return chargeJudgment(this.budgetGate, scopeId, cost);
      }

      default:
        throw new SenarsError(
          `Unknown cascade gates operation: ${(input as any).operation}`,
          'VALIDATION_ERROR'
        );
    }
  }

  protected override budgetFallback(error: string): CascadeGatesResult {
    return null as unknown as CascadeGatesResult;
  }

  override async isAvailable(): Promise<boolean> {
    return true;
  }
}

/** Create a cascade gates oracle for groundedness. */
export function createGroundednessOracle(
  manifold: JudgmentManifold,
  embeddingCache: EmbeddingCache,
  config: Partial<Omit<CascadeGatesOracleConfig, 'operation' | 'manifold' | 'embeddingCache'>> = {}
): CascadeGatesOracle {
  return new CascadeGatesOracle({
    operation: 'cascade.groundedness',
    provider: 'cascade-groundedness',
    manifold,
    embeddingCache,
    ...config,
  });
}

/** Create a cascade gates oracle for trace grading. */
export function createTraceGradeOracle(
  manifold: JudgmentManifold,
  embeddingCache: EmbeddingCache,
  config: Partial<Omit<CascadeGatesOracleConfig, 'operation' | 'manifold' | 'embeddingCache'>> = {}
): CascadeGatesOracle {
  return new CascadeGatesOracle({
    operation: 'cascade.traceGrade',
    provider: 'cascade-trace',
    manifold,
    embeddingCache,
    ...config,
  });
}

/** Create a cascade gates oracle for wake gate. */
export function createWakeGateOracle(
  manifold: JudgmentManifold,
  embeddingCache: EmbeddingCache,
  config: Partial<Omit<CascadeGatesOracleConfig, 'operation' | 'manifold' | 'embeddingCache'>> = {}
): CascadeGatesOracle {
  return new CascadeGatesOracle({
    operation: 'cascade.wakeGate',
    provider: 'cascade-wake',
    manifold,
    embeddingCache,
    ...config,
  });
}

/** Create a cascade gates oracle for resource charging. */
export function createResourceChargeOracle(
  manifold: JudgmentManifold,
  embeddingCache: EmbeddingCache,
  budgetGate: KernelBudgetGate,
  config: Partial<
    Omit<CascadeGatesOracleConfig, 'operation' | 'manifold' | 'embeddingCache' | 'budgetGate'>
  > = {}
): CascadeGatesOracle {
  return new CascadeGatesOracle({
    operation: 'cascade.resourceCharge',
    provider: 'cascade-resource',
    manifold,
    embeddingCache,
    budgetGate,
    ...config,
  });
}

/** Register all cascade gates oracles with the registry. */
export function registerCascadeGatesOracles(registry: OracleRegistry, 
  manifold: JudgmentManifold,
  embeddingCache: EmbeddingCache,
  budgetGate: KernelBudgetGate | undefined,
  getContrastive: CascadeGatesOracleConfig['getContrastive'],
  pinStore?: OraclePinStore
): CascadeGatesOracle[] {
  const oracles: CascadeGatesOracle[] = [
    createGroundednessOracle(manifold, embeddingCache, { getContrastive }),
    createTraceGradeOracle(manifold, embeddingCache, { getContrastive }),
    createWakeGateOracle(manifold, embeddingCache),
  ];

  if (budgetGate) {
    oracles.push(createResourceChargeOracle(manifold, embeddingCache, budgetGate));
  }

  if (pinStore) {
    for (const oracle of oracles) {
      oracle.setPinStore(pinStore);
    }
  }
  for (const oracle of oracles) {
    registry.register(oracle);
  }

  return oracles;
}
