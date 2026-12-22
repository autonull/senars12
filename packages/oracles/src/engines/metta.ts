/**
 * MeTTa Oracle — MeTTa evaluation/rewriting through the oracle seam.
 */

import type { BudgetResource } from '@senars/budget/budget';
import { parseMeTTa } from '@senars/metta/parser/runtime';
import { createMeTTa, type MeTTaRuntime } from '@senars/metta/runtime/builder';
import type { MeTTaAtom } from '@senars/metta/types/ast';
import type { OracleConfig, OracleInput } from '../oracle';
import { PinnedOracle } from '../pinned';

/** Input for MeTTa evaluation. */
export interface MettaInput extends OracleInput {
  operation: 'engine.metta';
  args: [expression: string, options?: MettaOptions];
}

/** MeTTa execution options. */
export interface MettaOptions {
  /** Timeout in milliseconds. */
  timeoutMs?: number;
  /** Maximum number of steps. */
  maxSteps?: number;
  /** Memory limit in bytes. */
  memoryLimit?: number;
  /** Space to evaluate in. */
  space?: string;
}

/** MeTTa execution result. */
export interface MettaResult {
  /** Result atoms. */
  results: MettaAtom[];
  /** Whether evaluation succeeded. */
  success: boolean;
  /** Error message if failed. */
  error?: string;
  /** Duration in ms. */
  durationMs: number;
}

/** MeTTa atom for JSON serialization. */
export type MettaAtom =
  | { kind: 'symbol'; value: string }
  | { kind: 'number'; value: number }
  | { kind: 'expression'; operator: MettaAtom; args: MettaAtom[] }
  | { kind: 'variable'; name: string }
  | { kind: 'grounded'; type: string; value: string };

/** MeTTa Oracle configuration. */
export interface MettaOracleConfig extends OracleConfig {
  operation: 'engine.metta';
  /** Default timeout. */
  defaultTimeoutMs?: number;
  /** Default max steps. */
  defaultMaxSteps?: number;
}

/** MeTTa Oracle implementation. */
export class MettaOracle extends PinnedOracle<MettaInput, MettaResult> {
  public readonly operation: 'engine.metta' = 'engine.metta';
  public readonly provider: string = 'metta';
  public readonly version?: string;
  public readonly budgetResource?: BudgetResource;

  private runtime: MeTTaRuntime;
  private defaultTimeoutMs: number;
  private defaultMaxSteps: number;

  constructor(config: MettaOracleConfig) {
    super();
    this.version = config.version;
    this.budgetResource = config.budgetResource;
    this.defaultBudgetSlice = config.budgetSlice;
    this.defaultTimeoutMs = config.defaultTimeoutMs ?? 30000;
    this.defaultMaxSteps = config.defaultMaxSteps ?? 1000;
    this.runtime = createMeTTa();
  }

  private atomToJson(atom: MeTTaAtom): MettaAtom {
    switch (atom.kind) {
      case 0: // SymbolAtom
        return { kind: 'symbol', value: (atom as any).value };
      case 1: // VariableAtom
        return { kind: 'variable', name: (atom as any).name };
      case 2: // NumberAtom
        return { kind: 'number', value: (atom as any).value };
      case 3: // ExpressionAtom
        return {
          kind: 'expression',
          operator: this.atomToJson((atom as any).operator),
          args: (atom as any).args.map((a: MeTTaAtom) => this.atomToJson(a)),
        };
      case 4: // GroundedAtom
        return { kind: 'grounded', type: (atom as any).type, value: (atom as any).value };
      default:
        return { kind: 'symbol', value: String(atom) };
    }
  }

  protected async execute(input: MettaInput): Promise<MettaResult> {
    const [expression, options] = input.args;
    const timeoutMs = options?.timeoutMs ?? this.defaultTimeoutMs;
    const maxSteps = options?.maxSteps ?? this.defaultMaxSteps;
    const memoryLimit = options?.memoryLimit;

    const startTs = Date.now();

    try {
      const program = parseMeTTa(expression);

      const { Effect } = await import('effect');

      const result = await Effect.runPromise(
        this.runtime.evaluate(program, {
          maxSteps,
          timeout: timeoutMs,
          memoryLimit,
        }) as any
      );

      const durationMs = Date.now() - startTs;

      return {
        success: true,
        results: [this.atomToJson(result as MeTTaAtom)],
        durationMs,
      };
    } catch (e) {
      const durationMs = Date.now() - startTs;
      const error = e instanceof Error ? e.message : String(e);

      return {
        success: false,
        results: [],
        error,
        durationMs,
      };
    }
  }

  protected override budgetFallback(error: string): MettaResult {
    return { success: false, results: [], error, durationMs: 0 };
  }

  override async isAvailable(): Promise<boolean> {
    try {
      const testRuntime = createMeTTa();
      const { Effect } = await import('effect');
      const { parseMeTTa } = await import('@senars/metta/parser/runtime');
      await Effect.runPromise(
        testRuntime.evaluate(parseMeTTa('(= 1 1)')) as any
      );
      return true;
    } catch {
      return false;
    }
  }
}

/** Create a MeTTa oracle. */
export function createMettaOracle(
  config: Partial<Omit<MettaOracleConfig, 'operation'>> = {}
): MettaOracle {
  return new MettaOracle({
    operation: 'engine.metta',
    provider: 'metta',
    ...config,
  });
}
