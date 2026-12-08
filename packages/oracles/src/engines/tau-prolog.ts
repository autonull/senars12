/**
 * Tau Prolog Oracle — Prolog reasoning through the oracle seam.
 */

import type { BudgetResource } from '@senars/budget/budget';
import { SenarsError } from '@senars/errors/senars-error';
import type { OracleConfig, OracleInput } from '../oracle';
import { PinnedOracle } from '../pinned';

/** Input for Tau Prolog query. */
export interface TauPrologInput extends OracleInput {
  operation: 'engine.tau-prolog';
  args: [program: string, query: string, options?: TauPrologOptions];
}

/** Tau Prolog execution options. */
export interface TauPrologOptions {
  /** Timeout in milliseconds. */
  timeoutMs?: number;
  /** Maximum number of solutions. */
  maxSolutions?: number;
  /** Whether to include statistics. */
  stats?: boolean;
}

/** Tau Prolog solution. */
export interface TauPrologSolution {
  /** Variable bindings. */
  bindings: Record<string, unknown>;
  /** Solution number. */
  number: number;
}

/** Tau Prolog execution result. */
export interface TauPrologResult {
  /** Whether the query succeeded. */
  success: boolean;
  /** Solutions found. */
  solutions: TauPrologSolution[];
  /** Statistics. */
  stats?: Record<string, unknown>;
  /** Error message if failed. */
  error?: string;
  /** Duration in ms. */
  durationMs: number;
}

/** Tau Prolog Oracle configuration. */
export interface TauPrologOracleConfig extends OracleConfig {
  operation: 'engine.tau-prolog';
  /** Default timeout. */
  defaultTimeoutMs?: number;
  /** Default max solutions. */
  defaultMaxSolutions?: number;
}

/** Tau Prolog Oracle implementation. */
export class TauPrologOracle extends PinnedOracle<TauPrologInput, TauPrologResult> {
  public readonly operation: 'engine.tau-prolog' = 'engine.tau-prolog';
  public readonly provider: string = 'tau-prolog';
  public readonly version?: string;
  public readonly budgetResource?: BudgetResource;

  private defaultTimeoutMs: number;
  private defaultMaxSolutions: number;

  constructor(config: TauPrologOracleConfig) {
    super();
    this.version = config.version;
    this.budgetResource = config.budgetResource;
    this.defaultBudgetSlice = config.budgetSlice;
    this.defaultTimeoutMs = config.defaultTimeoutMs ?? 30000;
    this.defaultMaxSolutions = config.defaultMaxSolutions ?? 100;
  }

  protected async execute(input: TauPrologInput): Promise<TauPrologResult> {
    const [program, query, options] = input.args;
    const timeoutMs = options?.timeoutMs ?? this.defaultTimeoutMs;
    const maxSolutions = options?.maxSolutions ?? this.defaultMaxSolutions;
    const includeStats = options?.stats ?? false;

    // Dynamically import tau-prolog to avoid requiring it as a dependency
    let pl: any;
    try {
      pl = await import('tau-prolog');
    } catch {
      throw new SenarsError(
        'tau-prolog not installed. Install with: pnpm add tau-prolog',
        'OPERATION_ERROR',
        { suggestion: 'pnpm add tau-prolog' }
      );
    }

    const startTs = Date.now();
    const session = pl.create(1000); // 1000ms limit per query

    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(
          new SenarsError(`Tau Prolog query timeout after ${timeoutMs}ms`, 'TIMEOUT', {
            timeoutMs,
            elapsedMs: Date.now() - startTs,
          })
        );
      }, timeoutMs);

      session.consult(program, {
        success: () => {
          session.query(query, {
            success: (goal: any) => {
              const solution: TauPrologSolution = {
                bindings: {},
                number: this.stats.successfulCalls + 1,
              };

              // Extract variable bindings
              for (const [key, value] of goal.substitution.links) {
                solution.bindings[key.id] = this.termToJS(value);
              }

              // Check if we have enough solutions
              if (this.stats.successfulCalls >= maxSolutions) {
                clearTimeout(timeout);
                resolve({
                  success: true,
                  solutions: [solution],
                  durationMs: Date.now() - startTs,
                });
                return;
              }

              // Continue for more solutions
              session.answer(goal, {
                success: (nextGoal: any) => {
                  const nextSolution: TauPrologSolution = {
                    bindings: {},
                    number: this.stats.successfulCalls + 2,
                  };
                  for (const [key, value] of nextGoal.substitution.links) {
                    nextSolution.bindings[key.id] = this.termToJS(value);
                  }
                  // This is simplified - in practice you'd loop
                },
                error: (err: any) => {
                  clearTimeout(timeout);
                  resolve({
                    success: true,
                    solutions: [solution],
                    durationMs: Date.now() - startTs,
                  });
                },
                fail: () => {
                  clearTimeout(timeout);
                  resolve({
                    success: true,
                    solutions: [solution],
                    durationMs: Date.now() - startTs,
                  });
                },
                limit: () => {
                  clearTimeout(timeout);
                  resolve({
                    success: true,
                    solutions: [solution],
                    durationMs: Date.now() - startTs,
                  });
                },
              });
            },
            error: (err: any) => {
              clearTimeout(timeout);
              resolve({
                success: false,
                solutions: [],
                error: err?.message ?? String(err),
                durationMs: Date.now() - startTs,
              });
            },
            fail: () => {
              clearTimeout(timeout);
              resolve({
                success: false,
                solutions: [],
                error: 'Query failed',
                durationMs: Date.now() - startTs,
              });
            },
            limit: () => {
              clearTimeout(timeout);
              resolve({
                success: false,
                solutions: [],
                error: 'Query limit exceeded',
                durationMs: Date.now() - startTs,
              });
            },
          });
        },
        error: (err: any) => {
          clearTimeout(timeout);
          resolve({
            success: false,
            solutions: [],
            error: err?.message ?? String(err),
            durationMs: Date.now() - startTs,
          });
        },
      });
    });
  }

  private termToJS(term: any): unknown {
    if (term instanceof term.constructor.Term) {
      if (term.constructor.name === 'Var') {
        return { type: 'var', name: term.id };
      } else if (term.constructor.name === 'Num') {
        return term.value;
      } else if (term.constructor.name === 'Term') {
        return {
          type: 'compound',
          name: term.id,
          args: term.args.map((arg: any) => this.termToJS(arg)),
        };
      }
    }
    return term;
  }

  protected override budgetFallback(error: string): TauPrologResult {
    return { success: false, solutions: [], error, durationMs: 0 };
  }

  override async isAvailable(): Promise<boolean> {
    try {
      await import('tau-prolog');
      return true;
    } catch {
      return false;
    }
  }
}

/** Create a Tau Prolog oracle. */
export function createTauPrologOracle(
  config: Partial<Omit<TauPrologOracleConfig, 'operation'>> = {}
): TauPrologOracle {
  return new TauPrologOracle({
    operation: 'engine.tau-prolog',
    provider: 'tau-prolog',
    ...config,
  });
}
