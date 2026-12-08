/**
 * Internal Simulation / Imagination Oracle — wraps ScenarioGenerator,
 * HiddenModelOracle, and CognitiveTreadmill through the oracle seam.
 */

import type { BudgetResource } from '@senars/budget/budget';
import { SenarsError } from '@senars/errors/senars-error';
import type { ILMService } from '@senars/lm/interfaces';
import type { EpisodicMemory } from '@senars/memory/EpisodicMemory';
import type { ToolSet } from '@senars/tools/adapters/index';
import {
  createScenarioGenTools,
  type ScenarioResult,
  type ScenarioSpec,
} from '@senars/tools/adapters/scenario-gen';
import { createLogger } from '@senars/util/logger';
import type {OracleConfig, OracleInput, OracleRegistry} from './oracle';
import { PinnedOracle } from './pinned';
import type { OraclePinStore } from './pins';

const logger = createLogger({ scope: 'oracles:imagination' });

/** Input for generating scenarios. */
export interface ImaginationGenerateInput extends OracleInput {
  operation: 'imagination.generate';
  args: [seed: string, profile?: string, count?: number];
}

/** Input for running scenarios. */
export interface ImaginationRunInput extends OracleInput {
  operation: 'imagination.run';
  args: [spec: ScenarioSpec];
}

/** Input for getting scenario profiles. */
export interface ImaginationProfilesInput extends OracleInput {
  operation: 'imagination.profiles';
  args: [];
}

/** Imagination Oracle configuration. */
export interface ImaginationOracleConfig extends OracleConfig {
  operation: 'imagination.generate' | 'imagination.run' | 'imagination.profiles';
  nar?: any;
  episodicMemory?: EpisodicMemory;
  lmService?: ILMService;
  rlfpLearner?: { reward: (reward: number, correlationId: string) => void };
}

/** Call input for the Imagination oracle. */
export type ImaginationInput =
  | ImaginationGenerateInput
  | ImaginationRunInput
  | ImaginationProfilesInput;

/** Call output from the Imagination oracle. */
export type ImaginationOutput =
  | {
      success: boolean;
      seed: string;
      profile: string;
      scenarios_generated: number;
      scenarios_executed: number;
      specs: ScenarioSpec[];
      results: ScenarioResult[];
      summary: { passed: number; failed: number; avg_reward: number };
    }
  | ScenarioResult
  | string[];

/** Imagination Oracle implementation. */
export class ImaginationOracle extends PinnedOracle<ImaginationInput, ImaginationOutput> {
  public readonly operation: ImaginationOracleConfig['operation'];
  public readonly provider: string;
  public readonly version?: string;
  public readonly budgetResource?: BudgetResource;

  private nar?: any;
  private episodicMemory?: EpisodicMemory;
  private lmService?: ILMService;
  private rlfpLearner?: ImaginationOracleConfig['rlfpLearner'];
  private scenarioTools: ToolSet | null = null;

  constructor(config: ImaginationOracleConfig) {
    super();
    this.operation = config.operation;
    this.provider = config.provider;
    this.version = config.version;
    this.budgetResource = config.budgetResource;
    this.defaultBudgetSlice = config.budgetSlice;
    this.nar = config.nar;
    this.episodicMemory = config.episodicMemory;
    this.lmService = config.lmService;
    this.rlfpLearner = config.rlfpLearner;

    if (this.lmService || this.nar || this.episodicMemory) {
      this.scenarioTools = createScenarioGenTools({
        nar: this.nar,
        episodicMemory: this.episodicMemory,
        lmService: this.lmService,
        rlfpLearner: this.rlfpLearner,
      });
    }
  }

  protected async execute(input: ImaginationInput): Promise<ImaginationOutput> {
    switch (this.operation) {
      case 'imagination.generate': {
        const args = input.args as [string, string?, number?];
        const [seed, profile = 'auto', count = 1] = args;
        if (!this.scenarioTools)
          throw new SenarsError(
            'Scenario tools not initialized (missing dependencies)',
            'VALIDATION_ERROR'
          );
        const generate_scenarios = this.scenarioTools.generate_scenarios!;
        const execute = generate_scenarios.execute as unknown as (
          args: { seed: string; profile: string; count: number; injectEpisodes: boolean },
          options?: Record<string, unknown>
        ) => Promise<any>;
        const result = await execute({ seed, profile, count, injectEpisodes: true }, {});
        return result;
      }

      case 'imagination.run': {
        const args = input.args as [ScenarioSpec];
        const [spec] = args;
        if (!this.nar) throw new SenarsError('NAR instance not configured', 'CONFIGURATION_ERROR');
        const { runScenario, calculateScenarioReward, validators } = await import(
          '@senars/tools/adapters/scenario-execute'
        );
        const result = await runScenario(this.nar, spec);
        const reward = calculateScenarioReward(result, spec);
        result.criteria_results = validators.reduce(
          (acc, v) => {
            const validation = v.validate(result, spec);
            acc[v.name] = validation.passed;
            return acc;
          },
          {} as Record<string, boolean>
        );
        if (this.episodicMemory) {
          // injectScenarioEpisodes is not exported, replicate its logic here
          try {
            await this.episodicMemory.log(
              'error',
              `Scenario ${spec.name} ${result.success ? 'passed' : 'failed'}`,
              {
                type: 'scenario_result',
                scenario: spec.name,
                profile: spec.metadata.profile,
                success: result.success,
                steps: result.steps_executed,
                duration_ms: result.duration_ms,
                contradictions: result.contradictions_detected,
                events: result.cognitive_events,
                derivations: result.derived_beliefs.length,
                reward,
                criteria: result.criteria_results,
              }
            );

            if (!result.success) {
              await this.episodicMemory.log('error', `(^fixScenario("${spec.name}"))!`, {
                type: 'fix_scenario_goal',
                scenario: spec.name,
                errors: [result.error ?? 'Unknown failure'],
              });
            }
          } catch (error: unknown) {
            logger.warn('Failed to inject scenario episodes', { error });
          }
        }
        if (this.rlfpLearner) {
          this.rlfpLearner.reward(reward, `scenario:${spec.name}`);
        }
        return result;
      }

      case 'imagination.profiles': {
        const { SCENARIO_PROFILES } = await import('@senars/tools/adapters/scenario-profiles');
        return [...SCENARIO_PROFILES] as string[];
      }

      default:
        throw new SenarsError(
          `Unknown imagination operation: ${(input as any).operation}`,
          'VALIDATION_ERROR'
        );
    }
  }

  protected override budgetFallback(error: string): ImaginationOutput {
    return null as unknown as ImaginationOutput;
  }

  override async isAvailable(): Promise<boolean> {
    return this.scenarioTools !== null;
  }
}

/** Create an imagination oracle for generation. */
export function createImaginationGenerateOracle(
  nar: any | undefined,
  episodicMemory: EpisodicMemory | undefined,
  lmService: ILMService | undefined,
  rlfpLearner: ImaginationOracleConfig['rlfpLearner'],
  config: Partial<
    Omit<
      ImaginationOracleConfig,
      'operation' | 'nar' | 'episodicMemory' | 'lmService' | 'rlfpLearner'
    >
  > = {}
): ImaginationOracle {
  return new ImaginationOracle({
    operation: 'imagination.generate',
    provider: 'imagination',
    nar,
    episodicMemory,
    lmService,
    rlfpLearner,
    ...config,
  });
}

/** Create an imagination oracle for running. */
export function createImaginationRunOracle(
  nar: any,
  episodicMemory: EpisodicMemory | undefined,
  rlfpLearner: ImaginationOracleConfig['rlfpLearner'],
  config: Partial<
    Omit<ImaginationOracleConfig, 'operation' | 'nar' | 'episodicMemory' | 'rlfpLearner'>
  > = {}
): ImaginationOracle {
  return new ImaginationOracle({
    operation: 'imagination.run',
    provider: 'imagination',
    nar,
    episodicMemory,
    rlfpLearner,
    ...config,
  });
}

/** Create an imagination oracle for profiles. */
export function createImaginationProfilesOracle(
  config: Partial<Omit<ImaginationOracleConfig, 'operation'>> = {}
): ImaginationOracle {
  return new ImaginationOracle({
    operation: 'imagination.profiles',
    provider: 'imagination',
    ...config,
  });
}

/** Register all imagination oracles with the registry. */
export function registerImaginationOracles(registry: OracleRegistry, 
  nar: any | undefined,
  episodicMemory: EpisodicMemory | undefined,
  lmService: ILMService | undefined,
  rlfpLearner: ImaginationOracleConfig['rlfpLearner'],
  pinStore?: OraclePinStore
): ImaginationOracle[] {
  const oracles: ImaginationOracle[] = [
    createImaginationGenerateOracle(nar, episodicMemory, lmService, rlfpLearner),
    createImaginationRunOracle(nar!, episodicMemory, rlfpLearner),
    createImaginationProfilesOracle(),
  ];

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
