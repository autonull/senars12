/**
 * MiniSat Oracle — SAT solving through the oracle seam.
 */

import { randomUUID } from 'crypto';
import { promises as fs } from 'fs';
import { join } from 'path';
import type { BudgetResource } from '@senars/budget/budget';
import { SenarsError } from '@senars/errors/senars-error';
import type { OracleConfig, OracleInput } from '../oracle';
import { PinnedOracle } from '../pinned';
import { isBinaryAvailable, runBinary, type SolverOutput } from './binary-runner';

/** Input for MiniSat SAT solving. */
export interface MiniSatInput extends OracleInput {
  operation: 'engine.minisat';
  args: [cnf: string, options?: MiniSatOptions];
}

/** MiniSat execution options. */
export interface MiniSatOptions {
  /** Timeout in milliseconds. */
  timeoutMs?: number;
  /** Additional command-line arguments. */
  args?: string[];
}

/** MiniSat execution result. */
export interface MiniSatResult extends SolverOutput {
  /** Solver result: 'SAT', 'UNSAT', 'UNKNOWN'. */
  result: 'SAT' | 'UNSAT' | 'UNKNOWN';
  /** Model (if SAT) - variable assignments. */
  model?: Map<number, boolean>;
  /** Model as array (for JSON serialization). */
  modelArray?: number[];
}

/** MiniSat Oracle configuration. */
export interface MiniSatOracleConfig extends OracleConfig {
  operation: 'engine.minisat';
  /** Path to MiniSat executable. */
  minisatPath?: string;
  /** Default timeout. */
  defaultTimeoutMs?: number;
}

/** MiniSat Oracle implementation. */
export class MiniSatOracle extends PinnedOracle<MiniSatInput, MiniSatResult> {
  public override readonly operation: 'engine.minisat' = 'engine.minisat';

  private minisatPath: string;
  private defaultTimeoutMs: number;

  constructor(config: MiniSatOracleConfig) {
    super({ ...config, provider: 'minisat' });
    this.minisatPath = config.minisatPath ?? 'minisat';
    this.defaultTimeoutMs = config.defaultTimeoutMs ?? 30000;
  }

  protected async execute(input: MiniSatInput): Promise<MiniSatResult> {
    const [cnf, options] = input.args;
    const timeoutMs = options?.timeoutMs ?? this.defaultTimeoutMs;
    const extraArgs = options?.args ?? [];

    // Write CNF to a temporary file
    const tempDir = join(process.cwd(), 'tmp');
    await fs.mkdir(tempDir, { recursive: true });
    const cnfFile = join(tempDir, `minisat-${randomUUID()}.cnf`);
    const outFile = join(tempDir, `minisat-${randomUUID()}.out`);

    try {
      await fs.writeFile(cnfFile, cnf);

      const args = [cnfFile, outFile, ...extraArgs];
      const run = await runBinary(this.minisatPath, args, undefined, timeoutMs, 'MiniSat');
      try {
        return await this.parseOutput(
          cnfFile,
          outFile,
          run.stdout,
          run.stderr,
          run.exitCode,
          run.durationMs
        );
      } finally {
        await Promise.allSettled([fs.unlink(cnfFile), fs.unlink(outFile)]);
      }
    } catch (e) {
      // Cleanup on error
      try {
        await fs.unlink(cnfFile);
      } catch {}
      throw e;
    }
  }

  private async parseOutput(
    cnfFile: string,
    outFile: string,
    stdout: string,
    stderr: string,
    exitCode: number,
    durationMs: number
  ): Promise<MiniSatResult> {
    const result: MiniSatResult = {
      result: 'UNKNOWN',
      stdout,
      stderr,
      exitCode,
      durationMs,
    };

    // MiniSat exit codes: 10 = SAT, 20 = UNSAT, 0 = UNKNOWN/ERROR
    if (exitCode === 10) {
      result.result = 'SAT';
      try {
        const outContent = await fs.readFile(outFile, 'utf-8');
        const model = this.parseModel(outContent);
        result.model = model;
        result.modelArray = Array.from(model.entries()).map(([var_, val]) => (val ? var_ : -var_));
      } catch {
        // Model parsing failed
      }
    } else if (exitCode === 20) {
      result.result = 'UNSAT';
    } else {
      result.result = 'UNKNOWN';
    }

    return result;
  }

  private parseModel(content: string): Map<number, boolean> {
    const model = new Map<number, boolean>();
    const lines = content.trim().split('\n');
    for (const line of lines) {
      const trimmed = line.trim();
      if (trimmed.startsWith('v ')) {
        const literals = trimmed.substring(2).trim().split(/\s+/).map(Number);
        for (const lit of literals) {
          if (lit === 0) continue; // End of model marker
          const var_ = Math.abs(lit);
          const val = lit > 0;
          model.set(var_, val);
        }
      }
    }
    return model;
  }

  override isAvailable(): Promise<boolean> {
    // MiniSat returns 1 on no args.
    return isBinaryAvailable(this.minisatPath, [], (code) => code === 0 || code === 1);
  }
}

/** Create a MiniSat oracle. */
export function createMiniSatOracle(
  config: Partial<Omit<MiniSatOracleConfig, 'operation'>> = {}
): MiniSatOracle {
  return new MiniSatOracle({
    operation: 'engine.minisat',
    provider: 'minisat',
    ...config,
  });
}
