/**
 * Z3 WASM Oracle — SMT solving through the oracle seam using z3-solver (WASM).
 */

import type { BudgetResource } from '@senars/budget/budget';
import { SenarsError } from '@senars/errors/senars-error';
import type { OracleConfig, OracleInput } from '../oracle';
import { PinnedOracle } from '../pinned';

/** Input for Z3 SMT solving. */
export interface Z3WasmInput extends OracleInput {
  operation: 'engine.z3';
  args: [script: string, options?: Z3WasmOptions];
}

/** Z3 execution options. */
export interface Z3WasmOptions {
  /** Timeout in milliseconds. */
  timeoutMs?: number;
  /** Additional command-line arguments (passed to solver config). */
  args?: string[];
  /** Input format: 'smtlib2' | 'smtlib1' */
  format?: 'smtlib2' | 'smtlib1';
}

/** Z3 execution result. */
export interface Z3WasmResult {
  /** Solver result: 'sat', 'unsat', 'unknown'. */
  result: 'sat' | 'unsat' | 'unknown';
  /** Model (if sat). */
  model?: string;
  /** Proof (if unsat). */
  proof?: string;
  /** Statistics. */
  stats?: Record<string, unknown>;
  /** Raw stdout. */
  stdout: string;
  /** Raw stderr. */
  stderr: string;
  /** Exit code. */
  exitCode: number;
  /** Duration in ms. */
  durationMs: number;
}

/** Z3 WASM Oracle configuration. */
export interface Z3WasmOracleConfig extends OracleConfig {
  operation: 'engine.z3';
  /** Default timeout. */
  defaultTimeoutMs?: number;
  /** Default format. */
  defaultFormat?: 'smtlib2' | 'smtlib1';
}

/** Z3 WASM Oracle implementation. */
export class Z3WasmOracle extends PinnedOracle<Z3WasmInput, Z3WasmResult> {
  public readonly operation: 'engine.z3' = 'engine.z3';
  public readonly provider: string = 'z3-wasm';
  public readonly version?: string;
  public readonly budgetResource?: BudgetResource;

  private defaultTimeoutMs: number;
  private defaultFormat: 'smtlib2' | 'smtlib1';

  constructor(config: Z3WasmOracleConfig) {
    super();
    this.version = config.version;
    this.budgetResource = config.budgetResource;
    this.defaultBudgetSlice = config.budgetSlice;
    this.defaultTimeoutMs = config.defaultTimeoutMs ?? 30000;
    this.defaultFormat = config.defaultFormat ?? 'smtlib2';
  }

  protected async execute(input: Z3WasmInput): Promise<Z3WasmResult> {
    const [script, options] = input.args;
    const timeoutMs = options?.timeoutMs ?? this.defaultTimeoutMs;
    const format = options?.format ?? this.defaultFormat;

    // Import z3-solver dynamically
    const { init } = await import('z3-solver');
    const { Context } = await init();

    const startTs = Date.now();
    const ctx = new Context('main');
    const solver = new ctx.Solver();

    return new Promise<Z3WasmResult>((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new SenarsError(`Z3 WASM query timeout after ${timeoutMs}ms`, 'TIMEOUT'));
      }, timeoutMs);

      try {
        // Parse SMT-LIB2 script using fromString
        if (format === 'smtlib2') {
          solver.fromString(script);
        } else {
          // For SMTLIB1, we'd need different parsing
          solver.fromString(script);
        }

        solver
          .check()
          .then((result) => {
            const durationMs = Date.now() - startTs;
            clearTimeout(timeout);

            const output: Z3WasmResult = {
              result,
              stdout: '',
              stderr: '',
              exitCode: result === 'sat' ? 0 : result === 'unsat' ? 0 : 1,
              durationMs,
            };

            if (result === 'sat') {
              const model = solver.model();
              output.model = model.toString();
            } else if (result === 'unsat') {
              // Z3 doesn't provide proofs easily in the high-level API
              output.proof = 'unsat';
            }

            resolve(output);
          })
          .catch((e) => {
            clearTimeout(timeout);
            reject(e);
          });
      } catch (e) {
        clearTimeout(timeout);
        reject(e);
      }
    });
  }

  protected override budgetFallback(error: string): Z3WasmResult {
    return {
      result: 'unknown' as const,
      stdout: '',
      stderr: '',
      exitCode: -1,
      durationMs: 0,
    };
  }

  override async isAvailable(): Promise<boolean> {
    try {
      const { init } = await import('z3-solver');
      await init();
      return true;
    } catch {
      return false;
    }
  }
}

/** Create a Z3 WASM oracle. */
export function createZ3WasmOracle(
  config: Partial<Omit<Z3WasmOracleConfig, 'operation'>> = {}
): Z3WasmOracle {
  return new Z3WasmOracle({
    operation: 'engine.z3',
    provider: 'z3-wasm',
    ...config,
  });
}
