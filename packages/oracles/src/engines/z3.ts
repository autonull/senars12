/**
 * Z3 Oracle — SMT solving through the oracle seam.
 */

import { spawn } from 'child_process';
import type { BudgetResource } from '@senars/budget/budget';
import { SenarsError } from '@senars/errors/senars-error';
import type { OracleConfig, OracleInput } from '../oracle';
import { PinnedOracle } from '../pinned';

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
export interface Z3Result {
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
  public readonly operation: 'engine.z3' = 'engine.z3';
  public readonly provider: string = 'z3';
  public readonly version?: string;
  public readonly budgetResource?: BudgetResource;

  private z3Path: string;
  private defaultTimeoutMs: number;
  private defaultFormat: 'smtlib2' | 'smtlib1';

  constructor(config: Z3OracleConfig) {
    super();
    this.version = config.version;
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

    const startTs = Date.now();
    return new Promise((resolve, reject) => {
      const child = spawn(this.z3Path, args, { timeout: timeoutMs });
      let stdout = '';
      let stderr = '';

      child.stdout.on('data', (data) => {
        stdout += data.toString();
      });
      child.stderr.on('data', (data) => {
        stderr += data.toString();
      });

      child.on('error', (err) => {
        reject(new SenarsError(`Z3 spawn error: ${err.message}`, 'OPERATION_ERROR'));
      });

      child.on('close', (code) => {
        const durationMs = Date.now() - startTs;
        const result = this.parseOutput(stdout, stderr, code ?? -1, durationMs);
        resolve(result);
      });

      // Write script to stdin. A solver exiting before consuming it leaves
      // the flush to fail EPIPE — unhandled, that stream 'error' crashes the
      // host instead of settling on close with the real exit code (S73
      // audit, oracle sibling of the spawned drivers' S72 stdin settle).
      child.stdin.on('error', () => undefined);
      child.stdin.write(script);
      child.stdin.end();
    });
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

  override async isAvailable(): Promise<boolean> {
    try {
      const child = spawn(this.z3Path, ['-version'], { timeout: 5000 });
      return new Promise((resolve) => {
        child.on('close', (code) => resolve(code === 0));
        child.on('error', () => resolve(false));
      });
    } catch {
      return false;
    }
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
