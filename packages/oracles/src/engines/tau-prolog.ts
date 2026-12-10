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

    // Dynamically import tau-prolog to avoid requiring it as a dependency.
    // It is CJS: the session factory lives on the default export.
    const pl: any = ((await import('tau-prolog').catch(() => null)) as any)?.default;
    if (!pl?.create) {
      throw new SenarsError(
        'tau-prolog not installed. Install with: pnpm add tau-prolog',
        'OPERATION_ERROR',
        { suggestion: 'pnpm add tau-prolog' }
      );
    }

    const startTs = Date.now();
    const session = pl.create(1000); // 1000ms limit per query
    const solutions: TauPrologSolution[] = [];

    // tau-prolog 0.3.4 callback API: consult defaults to file loading, so
    // inline programs must opt out with `file: false`; answers arrive one
    // per session.answer() call until fail/limit.
    const run = (async (): Promise<void> => {
      await new Promise<void>((resolveRun, rejectRun) =>
        session.consult(program, {
          file: false,
          success: () => resolveRun(),
          error: (err: any) => rejectRun(new Error(err?.message ?? String(err))),
        })
      );
      const goal = query.trim().endsWith('.') ? query.trim() : `${query.trim()}.`;
      await new Promise<void>((resolveRun, rejectRun) =>
        session.query(goal, {
          success: () => resolveRun(),
          error: (err: any) => rejectRun(new Error(err?.message ?? String(err))),
        })
      );
      await new Promise<void>((resolveRun) => {
        const next = (): void =>
          session.answer({
            success: (answer: any) => {
              const bindings: Record<string, unknown> = {};
              for (const [key, value] of Object.entries(answer.links ?? {})) {
                bindings[key] = this.termToJS(value);
              }
              solutions.push({ bindings, number: solutions.length + 1 });
              if (solutions.length >= maxSolutions) resolveRun();
              else next();
            },
            fail: () => resolveRun(),
            error: () => resolveRun(),
            limit: () => resolveRun(),
          });
        next();
      });
    })();

    let timer: NodeJS.Timeout | undefined;
    const timedOut = new Promise<never>((_, rejectRun) => {
      timer = setTimeout(
        () =>
          rejectRun(
            new SenarsError(`Tau Prolog query timeout after ${timeoutMs}ms`, 'TIMEOUT', {
              timeoutMs,
              elapsedMs: Date.now() - startTs,
            })
          ),
        timeoutMs
      );
    });

    try {
      await Promise.race([run, timedOut]);
      return {
        success: solutions.length > 0,
        solutions,
        ...(solutions.length === 0 ? { error: 'Query failed: no solutions' } : {}),
        durationMs: Date.now() - startTs,
      };
    } catch (error) {
      if (error instanceof SenarsError && error.code === 'TIMEOUT') throw error;
      return {
        success: false,
        solutions,
        error: error instanceof Error ? error.message : String(error),
        durationMs: Date.now() - startTs,
      };
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  private termToJS(term: any): unknown {
    const kind = term?.constructor?.name;
    if (kind === 'Var') return { type: 'var', name: term.id };
    if (kind === 'Num') return term.value;
    if (kind === 'Term') {
      // A 0-arity Term is a prolog atom, not a compound application.
      if (!term.args || term.args.length === 0) return term.id;
      return {
        type: 'compound',
        name: term.id,
        args: term.args.map((arg: any) => this.termToJS(arg)),
      };
    }
    return term?.id ?? term;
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
