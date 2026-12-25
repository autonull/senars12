/**
 * Clingo Oracle — ASP solving through the oracle seam.
 */

import type { BudgetResource } from '@senars/budget/budget';
import { SenarsError } from '@senars/errors/senars-error';
import type { OracleConfig, OracleInput } from '../oracle';
import { PinnedOracle } from '../pinned';
import { isBinaryAvailable, runBinary } from './binary-runner';

/** Input for Clingo ASP solving. */
export interface ClingoInput extends OracleInput {
  operation: 'engine.clingo';
  args: [program: string, options?: ClingoOptions];
}

/** Clingo execution options. */
export interface ClingoOptions {
  /** Timeout in milliseconds. */
  timeoutMs?: number;
  /** Number of models to compute (0 = all). */
  models?: number;
  /** Additional command-line arguments. */
  args?: string[];
  /** Output format: 'json' | 'text'. */
  format?: 'json' | 'text';
}

/** Clingo execution result. */
export interface ClingoResult {
  /** Solver result: 'SAT', 'UNSAT', 'UNKNOWN'. */
  result: 'SAT' | 'UNSAT' | 'UNKNOWN';
  /** Models found. */
  models: ClingoModel[];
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

/** Clingo model. */
export interface ClingoModel {
  /** Model number. */
  number: number;
  /** Atoms in the model. */
  atoms: string[];
  /** Optimization value (if any). */
  optimization?: number[];
  /** Cost (if any). */
  cost?: number[];
}

/** Clingo Oracle configuration. */
export interface ClingoOracleConfig extends OracleConfig {
  operation: 'engine.clingo';
  /** Path to Clingo executable. */
  clingoPath?: string;
  /** Default timeout. */
  defaultTimeoutMs?: number;
  /** Default number of models. */
  defaultModels?: number;
  /** Default output format. */
  defaultFormat?: 'json' | 'text';
}

/** Clingo Oracle implementation. */
export class ClingoOracle extends PinnedOracle<ClingoInput, ClingoResult> {
  public override readonly operation: 'engine.clingo' = 'engine.clingo';

  private clingoPath: string;
  private defaultTimeoutMs: number;
  private defaultModels: number;
  private defaultFormat: 'json' | 'text';

  constructor(config: ClingoOracleConfig) {
    super({ ...config, provider: 'clingo' });
    this.clingoPath = config.clingoPath ?? 'clingo';
    this.defaultTimeoutMs = config.defaultTimeoutMs ?? 30000;
    this.defaultModels = config.defaultModels ?? 0;
    this.defaultFormat = config.defaultFormat ?? 'json';
  }

  protected async execute(input: ClingoInput): Promise<ClingoResult> {
    const [program, options] = input.args;
    const timeoutMs = options?.timeoutMs ?? this.defaultTimeoutMs;
    const models = options?.models ?? this.defaultModels;
    const format = options?.format ?? this.defaultFormat;
    const extraArgs = options?.args ?? [];

    const args = ['--outf=' + format, models > 0 ? `-n ${models}` : '-n 0', ...extraArgs];
    const run = await runBinary(this.clingoPath, args, program, timeoutMs, 'Clingo');
    return this.parseOutput(run.stdout, run.stderr, run.exitCode, run.durationMs, format);
  }

  private parseOutput(
    stdout: string,
    stderr: string,
    exitCode: number,
    durationMs: number,
    format: 'json' | 'text'
  ): ClingoResult {
    const result: ClingoResult = {
      result: 'UNKNOWN',
      models: [],
      stdout,
      stderr,
      exitCode,
      durationMs,
    };

    if (format === 'json') {
      try {
        const parsed = JSON.parse(stdout);
        if (parsed.Result) {
          result.result = parsed.Result;
        }
        if (parsed.Models) {
          result.models = parsed.Models.map((m: any, i: number) => ({
            number: i + 1,
            atoms: m.Value?.map((v: any) => v.toString()) ?? [],
            optimization: m.Costs,
            cost: m.Costs,
          }));
        }
        if (parsed.Statistics) {
          result.stats = parsed.Statistics;
        }
      } catch {
        // Fall back to text parsing
        return this.parseTextOutput(stdout, stderr, exitCode, durationMs);
      }
    } else {
      return this.parseTextOutput(stdout, stderr, exitCode, durationMs);
    }

    return result;
  }

  private parseTextOutput(
    stdout: string,
    stderr: string,
    exitCode: number,
    durationMs: number
  ): ClingoResult {
    const result: ClingoResult = {
      result: 'UNKNOWN',
      models: [],
      stdout,
      stderr,
      exitCode,
      durationMs,
    };

    const lines = stdout.trim().split('\n');
    let currentModel: ClingoModel | null = null;

    for (const line of lines) {
      const trimmed = line.trim();
      if (trimmed.startsWith('SATISFIABLE')) {
        result.result = 'SAT';
      } else if (trimmed.startsWith('UNSATISFIABLE')) {
        result.result = 'UNSAT';
      } else if (trimmed.startsWith('UNKNOWN')) {
        result.result = 'UNKNOWN';
      } else if (trimmed.startsWith('Answer:')) {
        if (currentModel) {
          result.models.push(currentModel);
        }
        const atoms = trimmed
          .substring(7)
          .trim()
          .split(' ')
          .filter((a) => a);
        currentModel = {
          number: result.models.length + 1,
          atoms,
        };
      } else if (trimmed.startsWith('Optimization:')) {
        if (currentModel) {
          currentModel.optimization = trimmed
            .substring(13)
            .trim()
            .split(' ')
            .map(Number)
            .filter((n) => !isNaN(n));
        }
      }
    }

    if (currentModel) {
      result.models.push(currentModel);
    }

    return result;
  }

  override isAvailable(): Promise<boolean> {
    return isBinaryAvailable(this.clingoPath, ['--version']);
  }
}

/** Create a Clingo oracle. */
export function createClingoOracle(
  config: Partial<Omit<ClingoOracleConfig, 'operation'>> = {}
): ClingoOracle {
  return new ClingoOracle({
    operation: 'engine.clingo',
    provider: 'clingo',
    ...config,
  });
}
