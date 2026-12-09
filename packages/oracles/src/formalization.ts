/**
 * Formalization Oracle — wraps the formalizer through the oracle seam.
 *
 * This makes the formalizer capability available as a faculty via the oracle system.
 */

import type { ILMService } from '@senars/lm/interfaces';
import {
  createFormalizer,
  type Formalizer,
  type PerceivedInterpretation,
} from '@senars/nl/formalizer';
import type { GenerationInput, GenerationOutput } from '@senars/nl/generation';
import type { NLContext } from '@senars/nl/understanding';
import type { OracleConfig, OracleInput, OracleRegistry } from './oracle';
import { PinnedOracle } from './pinned';

/** Input for nlToFormal oracle call. */
export interface NLToFormalInput extends OracleInput {
  operation: 'formalization.nlToFormal';
  args: [text: string, ctx?: NLContext];
}

/** Input for formalToNl oracle call. */
export interface FormalToNlInput extends OracleInput {
  operation: 'formalization.formalToNl';
  args: [input: GenerationInput];
}

/** Formalization oracle configuration. */
export interface FormalizationOracleConfig extends OracleConfig {
  operation: 'formalization.nlToFormal' | 'formalization.formalToNl';
  lmService: ILMService | null | undefined;
}

/** Formalization oracle implementation — pinning/stats via the shared protocol. */
export class FormalizationOracle extends PinnedOracle<
  NLToFormalInput | FormalToNlInput,
  PerceivedInterpretation | GenerationOutput
> {
  public readonly operation: 'formalization.nlToFormal' | 'formalization.formalToNl';
  public readonly provider: string;
  public readonly version?: string;
  /** No budget resource is charged for formalization calls. */
  public readonly budgetResource: undefined = undefined;

  private readonly formalizer: Formalizer;

  constructor(config: FormalizationOracleConfig) {
    super();
    this.operation = config.operation;
    this.provider = config.provider;
    this.version = config.version;
    this.formalizer = createFormalizer(config.lmService);
  }

  protected async execute(
    input: NLToFormalInput | FormalToNlInput
  ): Promise<PerceivedInterpretation | GenerationOutput> {
    if (input.operation === 'formalization.nlToFormal') {
      const [text, ctx] = input.args;
      return this.formalizer.nlToFormal(text, ctx);
    }
    const [genInput] = input.args;
    return this.formalizer.formalToNl(genInput);
  }

  override async isAvailable(): Promise<boolean> {
    // The structured formalizer needs no backend; the LM formalizer is
    // selected by `createFormalizer` when a service is configured.
    return true;
  }
}

/** Create a formalization oracle for nlToFormal. */
export function createNLToFormalOracle(
  lmService: ILMService | null | undefined,
  config: Partial<Omit<FormalizationOracleConfig, 'operation' | 'lmService'>> = {}
): FormalizationOracle {
  return new FormalizationOracle({
    operation: 'formalization.nlToFormal',
    provider: lmService?.provider ?? 'structured',
    version: lmService?.model,
    lmService,
    ...config,
  });
}

/** Create a formalization oracle for formalToNl. */
export function createFormalToNlOracle(
  lmService: ILMService | null | undefined,
  config: Partial<Omit<FormalizationOracleConfig, 'operation' | 'lmService'>> = {}
): FormalizationOracle {
  return new FormalizationOracle({
    operation: 'formalization.formalToNl',
    provider: lmService?.provider ?? 'structured',
    version: lmService?.model,
    lmService,
    ...config,
  });
}

/** Register both formalization oracles with the registry. */
export function registerFormalizationOracles(
  registry: OracleRegistry,
  lmService: ILMService | null | undefined
): FormalizationOracle[] {
  const oracles = [createNLToFormalOracle(lmService), createFormalToNlOracle(lmService)];

  for (const oracle of oracles) {
    registry.register(oracle);
  }

  return oracles;
}
