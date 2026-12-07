/**
 * GBNF-Constrained Decoding Oracle — wraps action-grammar and constrained
 * generation through the oracle seam.
 */

import type { BudgetResource } from '../budget/budget';
import { SenarsError } from '../errors/senars-error';
import { actionGrammar } from '../lm/system-one/action-grammar';
import type { LMOracleService } from './lm';
import type { OracleConfig, OracleInput } from './oracle';
import { PinnedOracle } from './pinned';
import type { OraclePinStore } from './pins';

/** Input for generating GBNF grammar. */
export interface GbnfGenerateGrammarInput extends OracleInput {
  operation: 'gbnf.generateGrammar';
  args: [legalActions: readonly string[]];
}

/** Input for constrained generation with GBNF. */
export interface GbnfConstrainedGenerateInput extends OracleInput {
  operation: 'gbnf.constrainedGenerate';
  args: [
    prompt: string,
    grammar: string,
    options?: { task?: string; temperature?: number; maxTokens?: number },
  ];
}

/** Input for getting available actions. */
export interface GbnfGetActionsInput extends OracleInput {
  operation: 'gbnf.getActions';
  args: [state: unknown]; // Game state or context
}

/** GBNF Oracle configuration. */
export interface GbnfOracleConfig extends OracleConfig {
  operation: 'gbnf.generateGrammar' | 'gbnf.constrainedGenerate' | 'gbnf.getActions';
  lmService?: LMOracleService;
  actionProvider?: (state: unknown) => readonly string[];
}

/** Call input for the Gbnf oracle. */
export type GbnfInput =
  | GbnfGenerateGrammarInput
  | GbnfConstrainedGenerateInput
  | GbnfGetActionsInput;

/** Call output from the Gbnf oracle. */
export type GbnfOutput = string | { text: string; grammar: string } | readonly string[];

/** GBNF Oracle implementation. */
export class GbnfOracle extends PinnedOracle<GbnfInput, GbnfOutput> {
  public readonly operation: GbnfOracleConfig['operation'];
  public readonly provider: string;
  public readonly version?: string;
  public readonly budgetResource?: BudgetResource;

  private lmService?: LMOracleService;
  private actionProvider?: GbnfOracleConfig['actionProvider'];

  constructor(config: GbnfOracleConfig) {
    super();
    this.operation = config.operation;
    this.provider = config.provider;
    this.version = config.version;
    this.budgetResource = config.budgetResource;
    this.defaultBudgetSlice = config.budgetSlice;
    this.lmService = config.lmService;
    this.actionProvider = config.actionProvider;
  }

  protected async execute(input: GbnfInput): Promise<GbnfOutput> {
    switch (this.operation) {
      case 'gbnf.generateGrammar': {
        const args = input.args as [readonly string[]];
        const [legalActions] = args;
        return actionGrammar(legalActions);
      }

      case 'gbnf.constrainedGenerate': {
        const args = input.args as [
          string,
          string,
          {
            task?: 'compact' | 'fast' | 'quality' | 'structured';
            temperature?: number;
            maxTokens?: number;
          }?,
        ];
        const [prompt, grammar, options] = args;
        if (!this.lmService)
          throw new SenarsError(
            'LM service not configured for constrained generation',
            'CONFIGURATION_ERROR',
            { operation: 'gbnf.constrainedGenerate' }
          );

        const { generateObject } = await import('ai');
        const { zodSchema } = await import('ai');
        const { z } = await import('zod');

        const task = options?.task ?? 'structured';
        const model = this.lmService.getModel(task);
        if (!model)
          throw new SenarsError(`No model available for task: ${task}`, 'OPERATION_ERROR', {
            task,
            hasModel: this.lmService.hasModel(),
          });

        // Use the grammar as a constraint - we parse it to extract allowed values
        // For GBNF, we use a schema that matches the grammar's root rule
        const schema = zodSchema(z.string()); // Simplified - real impl would parse GBNF

        const result = await generateObject({
          model,
          prompt,
          schema: schema as any,
          temperature: options?.temperature,
          maxOutputTokens: options?.maxTokens,
        } as any);

        return { text: result.object as string, grammar: grammar };
      }

      case 'gbnf.getActions': {
        const args = input.args as [unknown];
        const [state] = args;
        if (!this.actionProvider)
          throw new SenarsError('Action provider not configured', 'CONFIGURATION_ERROR', {
            operation: 'gbnf.getActions',
          });
        return this.actionProvider(state);
      }

      default:
        throw new SenarsError(
          `Unknown GBNF operation: ${(input as any).operation}`,
          'VALIDATION_ERROR'
        );
    }
  }

  protected override budgetFallback(error: string): GbnfOutput {
    return null as unknown as GbnfOutput;
  }

  override async isAvailable(): Promise<boolean> {
    return true;
  }
}

/** Create a GBNF oracle for grammar generation. */
export function createGbnfGrammarOracle(
  config: Partial<Omit<GbnfOracleConfig, 'operation'>> = {}
): GbnfOracle {
  return new GbnfOracle({
    operation: 'gbnf.generateGrammar',
    provider: 'gbnf',
    ...config,
  });
}

/** Create a GBNF oracle for constrained generation. */
export function createGbnfConstrainedOracle(
  lmService: LMOracleService,
  config: Partial<Omit<GbnfOracleConfig, 'operation' | 'lmService'>> = {}
): GbnfOracle {
  return new GbnfOracle({
    operation: 'gbnf.constrainedGenerate',
    provider: 'gbnf',
    version: lmService.model,
    lmService,
    ...config,
  });
}

/** Create a GBNF oracle for action enumeration. */
export function createGbnfActionsOracle(
  actionProvider: (state: unknown) => readonly string[],
  config: Partial<Omit<GbnfOracleConfig, 'operation' | 'actionProvider'>> = {}
): GbnfOracle {
  return new GbnfOracle({
    operation: 'gbnf.getActions',
    provider: 'gbnf',
    actionProvider,
    ...config,
  });
}

/** Register all GBNF oracles with the registry. */
export function registerGbnfOracles(
  lmService: LMOracleService | undefined,
  actionProvider: ((state: unknown) => readonly string[]) | undefined,
  pinStore?: OraclePinStore
): GbnfOracle[] {
  const oracles: GbnfOracle[] = [createGbnfGrammarOracle()];

  if (lmService) {
    oracles.push(createGbnfConstrainedOracle(lmService));
  }

  if (actionProvider) {
    oracles.push(createGbnfActionsOracle(actionProvider));
  }

  if (pinStore) {
    for (const oracle of oracles) {
      oracle.setPinStore(pinStore);
    }
  }

  const { oracleRegistry } = require('./oracle');
  for (const oracle of oracles) {
    oracleRegistry.register(oracle);
  }

  return oracles;
}
