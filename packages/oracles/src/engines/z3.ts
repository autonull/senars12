/**
 * Z3 Oracle — SMT solving through the oracle seam.
 */

import type { BudgetResource } from '@senars/budget/budget';
import { SenarsError } from '@senars/errors/senars-error';
import type { OracleConfig, OracleInput } from '../oracle';
import { PinnedOracle } from '../pinned';
import { isBinaryAvailable, runBinary, type SolverOutput } from './binary-runner';

/** Input for Z3 SMT solving. */
export interface Z3Input extends OracleInput {
  operation: 'engine.z3';
  args: [script: string, options?: Z3Options];
}

/** Z3 execution options. */
export interface Z3Options {
  /** Timeout in milliseconds. */
  timeoutMs?: number;
  /** Additional command-line arguments. */
  args?: string[];
  /** Input format: 'smtlib2' | 'smtlib1' */
  format?: 'smtlib2' | 'smtlib1';
}

/** Z3 execution result. */
export interface Z3Result extends SolverOutput {
  /** Solver result: 'sat', 'unsat', 'unknown'. */
  result: 'sat' | 'unsat' | 'unknown';
  /** Model (if sat). */
  model?: string;
  /** Proof (if unsat). */
  proof?: string;
  /** Statistics. */
  stats?: Record<string, unknown>;
}

/** Z3 Oracle configuration. */
export interface Z3OracleConfig extends OracleConfig {
  operation: 'engine.z3';
  /** Path to Z3 executable. */
  z3Path?: string;
  /** Default timeout. */
  defaultTimeoutMs?: number;
  /** Default format. */
  defaultFormat?: 'smtlib2' | 'smtlib1';
}

/** Z3 Oracle implementation. */
export class Z3Oracle extends PinnedOracle<Z3Input, Z3Result> {
  public override readonly operation: 'engine.z3' = 'engine.z3';

  private z3Path: string;
  private defaultTimeoutMs: number;
  private defaultFormat: 'smtlib2' | 'smtlib1';

  constructor(config: Z3OracleConfig) {
    super({ ...config, provider: 'z3' });
    this.z3Path = config.z3Path ?? 'z3';
    this.defaultTimeoutMs = config.defaultTimeoutMs ?? 30000;
    this.defaultFormat = config.defaultFormat ?? 'smtlib2';
  }

  protected async execute(input: Z3Input): Promise<Z3Result> {
    const [script, options] = input.args;
    const timeoutMs = options?.timeoutMs ?? this.defaultTimeoutMs;
    const format = options?.format ?? this.defaultFormat;
    const extraArgs = options?.args ?? [];

    const args = [format === 'smtlib2' ? '-smt2' : '-smt', '-in', ...extraArgs];
    const run = await runBinary(this.z3Path, args, script, timeoutMs, 'Z3');
    return this.parseOutput(run.stdout, run.stderr, run.exitCode, run.durationMs);
  }

  private parseOutput(
    stdout: string,
    stderr: string,
    exitCode: number,
    durationMs: number
  ): Z3Result {
    const result: Z3Result = {
      result: 'unknown',
      stdout,
      stderr,
      exitCode,
      durationMs,
    };

    // Parse Z3 output
    const lines = stdout.trim().split('\n');
    for (const line of lines) {
      const trimmed = line.trim();
      if (trimmed === 'sat') {
        result.result = 'sat';
      } else if (trimmed === 'unsat') {
        result.result = 'unsat';
      } else if (trimmed === 'unknown') {
        result.result = 'unknown';
      } else if (trimmed.startsWith('(model')) {
        result.model = stdout.substring(stdout.indexOf('(model'));
      } else if (trimmed.startsWith('(proof')) {
        result.proof = stdout.substring(stdout.indexOf('(proof'));
      }
    }

    // Extract statistics
    const statsMatch = stdout.match(/\(:statistics (.*)\)/);
    if (statsMatch && statsMatch[1]) {
      try {
        result.stats = JSON.parse(statsMatch[1]);
      } catch {
        // Ignore parse errors
      }
    }

    return result;
  }

  override isAvailable(): Promise<boolean> {
    return isBinaryAvailable(this.z3Path, ['-version']);
  }
}

/** Create a Z3 oracle. */
export function createZ3Oracle(config: Partial<Omit<Z3OracleConfig, 'operation'>> = {}): Z3Oracle {
  return new Z3Oracle({
    operation: 'engine.z3',
    provider: 'z3',
    ...config,
  });
}
