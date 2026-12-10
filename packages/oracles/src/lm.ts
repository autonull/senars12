/**
 * LM Oracle — wraps LM service calls through the oracle seam.
 *
 * This is the bridge between the existing nar/src/lm/service/LMService
 * and the new oracle framework.
 */

import type { LMGenerateOptions, LMTask } from '@senars/types/llm';
import { generateObject, generateText, type LanguageModel, streamText, zodSchema } from 'ai';
import type { ZodSchema } from 'zod';
import type { BudgetResource } from '@senars/budget/budget';
import { SenarsError } from '@senars/errors/senars-error';
import type {OracleConfig, OracleInput, OracleMeta, OracleRegistry} from './oracle';
import { PinnedOracle } from './pinned';
import type { OraclePinStore } from './pins';

/** Input for LM generateText. */
export interface LMGenerateTextInput extends OracleInput {
  operation: 'lm.generateText';
  args: [prompt: string, options?: LMGenerateOptions];
}

/** Input for LM generateObject. */
export interface LMGenerateObjectInput extends OracleInput {
  operation: 'lm.generateObject';
  args: [prompt: string, schema: ZodSchema<unknown>, options?: LMGenerateOptions];
}

/** Input for LM stream. */
export interface LMStreamInput extends OracleInput {
  operation: 'lm.stream';
  args: [prompt: string, options?: Pick<LMGenerateOptions, 'task' | 'signal'>];
}

/** LM Oracle configuration. */
export interface LMOracleConfig extends OracleConfig {
  operation: 'lm.generateText' | 'lm.generateObject' | 'lm.stream';
  /** The LM service to delegate to. */
  lmService: LMOracleService;
  /** Default task if not specified. */
  defaultTask?: LMTask;
  /** Maximum output tokens. */
  maxOutputTokens?: number;
  /** Default temperature. */
  temperature?: number;
}

/**
 * Minimal interface for the LM service that the oracle needs.
 * This decouples the oracle from the concrete LMService implementation.
 */
export interface LMOracleService {
  readonly provider: string | undefined;
  readonly model: string | undefined;
  readonly available: boolean;

  getModel(task: LMTask, modelOverride?: string): LanguageModel | undefined;
  hasModel(): boolean;
  getStats(): { totalTokens: number };
}

/** Call input for the LM oracle. */
export type LMInput = LMGenerateTextInput | LMGenerateObjectInput | LMStreamInput;

/** Call output from the LM oracle. */
export type LMOutput = string | object | AsyncIterable<string>;

/** LM Oracle implementation. */
export class LMOracle extends PinnedOracle<LMInput, LMOutput> {
  public readonly operation: 'lm.generateText' | 'lm.generateObject' | 'lm.stream';
  public readonly provider: string;
  public readonly version?: string;
  public readonly budgetResource?: BudgetResource;

  private lmService: LMOracleService;
  private defaultTask: LMTask;
  private maxOutputTokens?: number;
  private temperature?: number;

  constructor(config: LMOracleConfig) {
    super();
    this.stats.totalTokens = 0;
    this.operation = config.operation;
    this.provider = config.provider;
    this.version = config.version;
    this.budgetResource = config.budgetResource;
    this.defaultBudgetSlice = config.budgetSlice;
    this.lmService = config.lmService;
    this.defaultTask = config.defaultTask ?? 'fast';
    this.maxOutputTokens = config.maxOutputTokens;
    this.temperature = config.temperature;
  }

  protected async execute(input: LMInput): Promise<LMOutput> {
    const [prompt, options] = input.args;

    switch (this.operation) {
      case 'lm.generateText': {
        const opts = options as LMGenerateOptions | undefined;
        const task = opts?.task ?? this.defaultTask;
        const model = this.lmService.getModel(task, opts?.model);
        if (!model) {
          throw new SenarsError(`No model available for task: ${task}`, 'OPERATION_ERROR');
        }

        const { text, usage } = await generateText({
          model,
          prompt,
          abortSignal: opts?.signal,
          temperature: opts?.temperature ?? this.temperature,
          maxOutputTokens: opts?.maxOutputTokens ?? this.maxOutputTokens,
        });

        if (usage && typeof (usage as { totalTokens?: number }).totalTokens === 'number') {
          this.stats.totalTokens =
            (this.stats.totalTokens ?? 0) + (usage as { totalTokens: number }).totalTokens;
        }

        return text;
      }

      case 'lm.generateObject': {
        const [_prompt, schema, opts] = input.args as [
          string,
          ZodSchema<unknown>,
          LMGenerateOptions | undefined,
        ];
        const task = opts?.task ?? 'structured';
        const model = this.lmService.getModel(task, opts?.model);
        if (!model) {
          throw new SenarsError(`No model available for task: ${task}`, 'OPERATION_ERROR');
        }

        const { object, usage } = await generateObject({
          model,
          prompt,
          schema: zodSchema(schema),
          temperature: opts?.temperature,
          abortSignal: opts?.signal,
        });

        if (usage && typeof (usage as { totalTokens?: number }).totalTokens === 'number') {
          this.stats.totalTokens =
            (this.stats.totalTokens ?? 0) + (usage as { totalTokens: number }).totalTokens;
        }

        return object as object;
      }

      case 'lm.stream': {
        const [_prompt, opts] = input.args as [
          string,
          Pick<LMGenerateOptions, 'task' | 'signal'> | undefined,
        ];
        const task = opts?.task ?? this.defaultTask;
        const model = this.lmService.getModel(task);
        if (!model) {
          throw new SenarsError(`No model available for task: ${task}`, 'OPERATION_ERROR');
        }

        const result = streamText({ model, prompt, abortSignal: opts?.signal });
        return result.textStream;
      }

      default:
        throw new SenarsError(`Unknown LM operation: ${this.operation}`, 'VALIDATION_ERROR');
    }
  }

  private extractTokens(
    value: string | object | AsyncIterable<string>
  ): { prompt: number; completion: number; total: number } | undefined {
    // The AI SDK surfaces above do not report usage counts here, so no
    // token accounting is claimed — undefined, never invented numbers.
    void value;
    return undefined;
  }

  protected override budgetFallback(error: string): LMOutput {
    return '' as LMOutput;
  }

  protected override metaExtras(value: LMOutput): Partial<OracleMeta> {
    return { tokens: this.extractTokens(value) };
  }

  override async isAvailable(): Promise<boolean> {
    return this.lmService.hasModel();
  }
}

/** Create an LM oracle for generateText. */
export function createLMGenerateTextOracle(
  lmService: LMOracleService,
  config: Partial<Omit<LMOracleConfig, 'operation' | 'lmService'>> = {}
): LMOracle {
  return new LMOracle({
    operation: 'lm.generateText',
    provider: lmService.provider ?? 'unknown',
    version: lmService.model,
    lmService,
    ...config,
  });
}

/** Create an LM oracle for generateObject. */
export function createLMGenerateObjectOracle(
  lmService: LMOracleService,
  config: Partial<Omit<LMOracleConfig, 'operation' | 'lmService'>> = {}
): LMOracle {
  return new LMOracle({
    operation: 'lm.generateObject',
    provider: lmService.provider ?? 'unknown',
    version: lmService.model,
    lmService,
    ...config,
  });
}

/** Create an LM oracle for stream. */
export function createLMStreamOracle(
  lmService: LMOracleService,
  config: Partial<Omit<LMOracleConfig, 'operation' | 'lmService'>> = {}
): LMOracle {
  return new LMOracle({
    operation: 'lm.stream',
    provider: lmService.provider ?? 'unknown',
    version: lmService.model,
    lmService,
    ...config,
  });
}

/** Register all LM oracles with the registry. */
export function registerLMOracles(registry: OracleRegistry, 
  lmService: LMOracleService,
  pinStore?: OraclePinStore
): LMOracle[] {
  const oracles = [
    createLMGenerateTextOracle(lmService),
    createLMGenerateObjectOracle(lmService),
    createLMStreamOracle(lmService),
  ];

  if (pinStore) {
    for (const oracle of oracles) {
      oracle.setPinStore(pinStore);
    }
  }

  // Register with global registry
  for (const oracle of oracles) {
    registry.register(oracle);
  }

  return oracles;
}
