/**
 * Credit Assignment Strategy Oracle — wraps MC-return labeling and manifold RL
 * agent through the oracle seam.
 */

import type { BudgetResource } from '@senars/budget/budget';
import { SenarsError } from '@senars/errors/senars-error';
import type { JudgmentDataset } from '@senars/lm/system-one/distill';
import {
  ManifoldRLAgent,
  type ManifoldRLAgentOptions,
  type ManifoldRLDecision,
} from '@senars/lm/system-one/manifold-rl-agent';
import { type McReturnInput, mcReturns, recordMcReturnLabels } from '@senars/lm/system-one/mc-return';
import type {
  EmbeddingCache,
  EmbeddingPointer,
  JudgmentManifold,
  ReasoningBudget,
} from '@senars/lm/system-one/types';
import type {OracleConfig, OracleInput, OracleRegistry} from './oracle';
import { PinnedOracle } from './pinned';
import type { OraclePinStore } from './pins';

/** Input for computing MC returns. */
export interface CreditAssignmentMcReturnInput extends OracleInput {
  operation: 'creditAssignment.mcReturn';
  args: [episodeId: string, ticks: readonly { action: string; reward: number }[], gamma?: number];
}

/** Input for recording MC return labels. */
export interface CreditAssignmentRecordMcReturnInput extends OracleInput {
  operation: 'creditAssignment.recordMcReturn';
  args: [input: McReturnInput];
}

/** Input for RL agent decision. */
export interface CreditAssignmentDecideInput extends OracleInput {
  operation: 'creditAssignment.decide';
  args: [gameState: unknown]; // Game<S, A> but we can't serialize generics
}

/** Input for RL agent step. */
export interface CreditAssignmentStepInput extends OracleInput {
  operation: 'creditAssignment.step';
  args: [gameState: unknown];
}

/** Input for running RL episode. */
export interface CreditAssignmentRunEpisodeInput extends OracleInput {
  operation: 'creditAssignment.runEpisode';
  args: [gameState: unknown, maxSteps?: number];
}

/** Credit Assignment Oracle configuration. */
export interface CreditAssignmentOracleConfig extends OracleConfig {
  operation:
    | 'creditAssignment.mcReturn'
    | 'creditAssignment.recordMcReturn'
    | 'creditAssignment.decide'
    | 'creditAssignment.step'
    | 'creditAssignment.runEpisode';
  cache: EmbeddingCache;
  manifold: JudgmentManifold;
  budget: ReasoningBudget;
  dataset?: JudgmentDataset;
  agentOptions?: Partial<ManifoldRLAgentOptions>;
}

/** Call input for the CreditAssignment oracle. */
export type CreditAssignmentInput =
  | CreditAssignmentMcReturnInput
  | CreditAssignmentRecordMcReturnInput
  | CreditAssignmentDecideInput
  | CreditAssignmentStepInput
  | CreditAssignmentRunEpisodeInput;

/** Call output from the CreditAssignment oracle. */
export type CreditAssignmentOutput =
  | number[]
  | number[]
  | {
      action: unknown;
      values: Map<string, number>;
      feasible: Map<string, boolean>;
      risks: Map<string, number>;
      pointer: EmbeddingPointer;
      stateId: string;
    }
  | ManifoldRLDecision
  | number;

/** Credit Assignment Oracle implementation. */
export class CreditAssignmentOracle extends PinnedOracle<
  CreditAssignmentInput,
  CreditAssignmentOutput
> {
  public readonly operation: CreditAssignmentOracleConfig['operation'];
  public readonly provider: string;
  public readonly version?: string;
  public readonly budgetResource?: BudgetResource;

  private cache: EmbeddingCache;
  private manifold: JudgmentManifold;
  private budget: ReasoningBudget;
  private dataset?: JudgmentDataset;
  private agent: ManifoldRLAgent | null = null;
  private agentOptions?: Partial<ManifoldRLAgentOptions>;

  constructor(config: CreditAssignmentOracleConfig) {
    super();
    this.operation = config.operation;
    this.provider = config.provider;
    this.version = config.version;
    this.budgetResource = config.budgetResource;
    this.defaultBudgetSlice = config.budgetSlice;
    this.cache = config.cache;
    this.manifold = config.manifold;
    this.budget = config.budget;
    this.dataset = config.dataset;
    this.agentOptions = config.agentOptions;

    if (
      config.operation !== 'creditAssignment.mcReturn' &&
      config.operation !== 'creditAssignment.recordMcReturn'
    ) {
      this.agent = new ManifoldRLAgent({
        cache: this.cache,
        manifold: this.manifold,
        budget: this.budget,
        dataset: this.dataset,
        ...this.agentOptions,
      });
    }
  }

  protected async execute(input: CreditAssignmentInput): Promise<CreditAssignmentOutput> {
    switch (this.operation) {
      case 'creditAssignment.mcReturn': {
        const args = input.args as [string, readonly { action: string; reward: number }[], number?];
        const [episodeId, ticks, gamma] = args;
        return mcReturns(ticks, gamma);
      }

      case 'creditAssignment.recordMcReturn': {
        const args = input.args as [McReturnInput];
        const [mcInput] = args;
        if (!this.dataset)
          throw new SenarsError('Dataset not configured for recording', 'CONFIGURATION_ERROR');
        return recordMcReturnLabels(this.dataset, mcInput);
      }

      case 'creditAssignment.decide': {
        const [gameState] = input.args;
        if (!this.agent) throw new SenarsError('RL agent not initialized', 'OPERATION_ERROR');
        // We can't directly call decide with a serialized game state
        // This would need a game registry or factory
        throw new SenarsError(
          'Decide requires live Game instance - use step or runEpisode instead',
          'VALIDATION_ERROR'
        );
      }

      case 'creditAssignment.step': {
        const [gameState] = input.args;
        if (!this.agent) throw new SenarsError('RL agent not initialized', 'OPERATION_ERROR');
        // Same issue - need live Game instance
        throw new SenarsError('Step requires live Game instance', 'VALIDATION_ERROR');
      }

      case 'creditAssignment.runEpisode': {
        const [gameState, maxSteps] = input.args;
        if (!this.agent) throw new SenarsError('RL agent not initialized', 'OPERATION_ERROR');
        throw new SenarsError('RunEpisode requires live Game instance', 'VALIDATION_ERROR');
      }

      default:
        throw new SenarsError(
          `Unknown credit assignment operation: ${(input as any).operation}`,
          'VALIDATION_ERROR'
        );
    }
  }

  protected override budgetFallback(error: string): CreditAssignmentOutput {
    return null as unknown as CreditAssignmentOutput;
  }

  override async isAvailable(): Promise<boolean> {
    return true;
  }
}

/** Create a credit assignment oracle for MC returns. */
export function createCreditAssignmentMcReturnOracle(
  config: Partial<Omit<CreditAssignmentOracleConfig, 'operation'>> = {}
): CreditAssignmentOracle {
  return new CreditAssignmentOracle({
    operation: 'creditAssignment.mcReturn',
    provider: 'credit-assignment',
    cache: config.cache!,
    manifold: config.manifold!,
    budget: config.budget!,
    ...config,
  });
}

/** Create a credit assignment oracle for recording MC returns. */
export function createCreditAssignmentRecordOracle(
  cache: EmbeddingCache,
  manifold: JudgmentManifold,
  budget: ReasoningBudget,
  dataset: JudgmentDataset,
  config: Partial<
    Omit<CreditAssignmentOracleConfig, 'operation' | 'cache' | 'manifold' | 'budget' | 'dataset'>
  > = {}
): CreditAssignmentOracle {
  return new CreditAssignmentOracle({
    operation: 'creditAssignment.recordMcReturn',
    provider: 'credit-assignment',
    cache,
    manifold,
    budget,
    dataset,
    ...config,
  });
}

/** Create a credit assignment oracle for RL agent. */
export function createCreditAssignmentAgentOracle(
  cache: EmbeddingCache,
  manifold: JudgmentManifold,
  budget: ReasoningBudget,
  dataset: JudgmentDataset | undefined,
  agentOptions: Partial<ManifoldRLAgentOptions> = {},
  config: Partial<
    Omit<
      CreditAssignmentOracleConfig,
      'operation' | 'cache' | 'manifold' | 'budget' | 'dataset' | 'agentOptions'
    >
  > = {}
): CreditAssignmentOracle {
  return new CreditAssignmentOracle({
    operation: 'creditAssignment.step', // Default to step, but agent handles all
    provider: 'credit-assignment',
    cache,
    manifold,
    budget,
    dataset,
    agentOptions,
    ...config,
  });
}

/** Register all credit assignment oracles with the registry. */
export function registerCreditAssignmentOracles(registry: OracleRegistry, 
  cache: EmbeddingCache,
  manifold: JudgmentManifold,
  budget: ReasoningBudget,
  dataset: JudgmentDataset | undefined,
  agentOptions: Partial<ManifoldRLAgentOptions> = {},
  pinStore?: OraclePinStore
): CreditAssignmentOracle[] {
  const oracles: CreditAssignmentOracle[] = [
    createCreditAssignmentMcReturnOracle({ cache, manifold, budget, dataset, agentOptions }),
    createCreditAssignmentRecordOracle(cache, manifold, budget, dataset!),
  ];

  // Note: agent operations need live Game instances, so we register a combined oracle
  // that can handle decide/step/runEpisode when a game is provided
  const agentOracle = createCreditAssignmentAgentOracle(
    cache,
    manifold,
    budget,
    dataset,
    agentOptions
  );
  oracles.push(agentOracle);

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
