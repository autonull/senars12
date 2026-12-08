/**
 * Portable Learned-Head Runtime Oracle — wraps WASI head bundle loading and
 * evaluation through the oracle seam.
 */

import type { BudgetResource } from '@senars/budget/budget';
import { SenarsError } from '@senars/errors/senars-error';
import { type LoadedHeadBundle, loadHeadBundle } from '@senars/lm/system-one/wasi-head-bundle';
import { type HeadRuntimeConfig } from '@senars/lm/system-one/wasi-runtime';
import type {OracleConfig, OracleInput, OracleRegistry} from './oracle';
import { PinnedOracle } from './pinned';
import type { OraclePinStore } from './pins';

/** Input for loading a head bundle. */
export interface LearnedHeadLoadInput extends OracleInput {
  operation: 'learnedHead.load';
  args: [
    wasmPath: string,
    modelDigest: string,
    dimension: number,
    allowedPaths?: string[],
    timeoutMs?: number,
  ];
}

/** Input for evaluating with a loaded head. */
export interface LearnedHeadEvaluateInput extends OracleInput {
  operation: 'learnedHead.evaluate';
  args: [embedding: Float32Array];
}

/** Input for getting head health. */
export interface LearnedHeadHealthInput extends OracleInput {
  operation: 'learnedHead.health';
  args: [];
}

/** Learned Head Oracle configuration. */
export interface LearnedHeadOracleConfig extends OracleConfig {
  operation: 'learnedHead.load' | 'learnedHead.evaluate' | 'learnedHead.health';
  defaultConfig?: HeadRuntimeConfig;
}

/** Call input for the LearnedHead oracle. */
export type LearnedHeadInput =
  | LearnedHeadLoadInput
  | LearnedHeadEvaluateInput
  | LearnedHeadHealthInput;

/** Call output from the LearnedHead oracle. */
export type LearnedHeadOutput =
  | LoadedHeadBundle
  | number
  | { status: string; modelDigest: string; dimension: number };

/** Learned Head Oracle implementation. */
export class LearnedHeadOracle extends PinnedOracle<LearnedHeadInput, LearnedHeadOutput> {
  public readonly operation: LearnedHeadOracleConfig['operation'];
  public readonly provider: string;
  public readonly version?: string;
  public readonly budgetResource?: BudgetResource;

  private loadedHead: LoadedHeadBundle | null = null;
  private currentConfig: HeadRuntimeConfig | null = null;

  constructor(config: LearnedHeadOracleConfig) {
    super();
    this.operation = config.operation;
    this.provider = config.provider;
    this.version = config.version;
    this.budgetResource = config.budgetResource;
    this.defaultBudgetSlice = config.budgetSlice;
    this.currentConfig = config.defaultConfig ?? null;
  }

  protected async execute(input: LearnedHeadInput): Promise<LearnedHeadOutput> {
    switch (this.operation) {
      case 'learnedHead.load': {
        const args = input.args as [string, string, number, string[]?, number?];
        const [wasmPath, modelDigest, dimension, allowedPaths, timeoutMs] = args;
        this.currentConfig = {
          provider: 'wasi',
          modelDigest,
          timeoutMs,
          allowedPaths,
        };
        this.loadedHead = await loadHeadBundle({
          wasmPath,
          modelDigest,
          dimension,
          allowedPaths,
          timeoutMs,
        });
        return this.loadedHead;
      }

      case 'learnedHead.evaluate': {
        const args = input.args as [Float32Array];
        const [embedding] = args;
        if (!this.loadedHead)
          throw new SenarsError('Head bundle not loaded', 'OPERATION_ERROR', {
            operation: 'learnedHead.evaluate',
            modelDigest: this.currentConfig?.modelDigest,
          });
        return this.loadedHead.evaluate(embedding);
      }

      case 'learnedHead.health': {
        if (!this.loadedHead || !this.currentConfig) {
          return { status: 'unloaded', modelDigest: '', dimension: 0 };
        }
        return {
          status: 'loaded',
          modelDigest: this.currentConfig.modelDigest ?? '',
          dimension: this.currentConfig.timeoutMs ?? 0, // reuse field for dimension storage
        };
      }

      default:
        throw new SenarsError(
          `Unknown learned-head operation: ${(input as any).operation}`,
          'VALIDATION_ERROR'
        );
    }
  }

  protected override budgetFallback(error: string): LearnedHeadOutput {
    return null as unknown as LearnedHeadOutput;
  }

  override async isAvailable(): Promise<boolean> {
    return this.loadedHead !== null;
  }
}

/** Create a learned-head oracle for loading. */
export function createLearnedHeadLoadOracle(
  config: Partial<Omit<LearnedHeadOracleConfig, 'operation'>> = {}
): LearnedHeadOracle {
  return new LearnedHeadOracle({
    operation: 'learnedHead.load',
    provider: 'learned-head',
    ...config,
  });
}

/** Create a learned-head oracle for evaluation. */
export function createLearnedHeadEvaluateOracle(
  config: Partial<Omit<LearnedHeadOracleConfig, 'operation'>> = {}
): LearnedHeadOracle {
  return new LearnedHeadOracle({
    operation: 'learnedHead.evaluate',
    provider: 'learned-head',
    ...config,
  });
}

/** Create a learned-head oracle for health. */
export function createLearnedHeadHealthOracle(
  config: Partial<Omit<LearnedHeadOracleConfig, 'operation'>> = {}
): LearnedHeadOracle {
  return new LearnedHeadOracle({
    operation: 'learnedHead.health',
    provider: 'learned-head',
    ...config,
  });
}

/** Register all learned-head oracles with the registry. */
export function registerLearnedHeadOracles(registry: OracleRegistry, pinStore?: OraclePinStore): LearnedHeadOracle[] {
  const oracles: LearnedHeadOracle[] = [
    createLearnedHeadLoadOracle(),
    createLearnedHeadEvaluateOracle(),
    createLearnedHeadHealthOracle(),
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
