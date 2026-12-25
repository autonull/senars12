/** Shared subprocess execution for binary solver engines. */

import { spawn } from 'child_process';
import { SenarsError } from '@senars/errors/senars-error';

export interface SolverOutput {
  /** Raw stdout. */
  stdout: string;
  /** Raw stderr. */
  stderr: string;
  /** Exit code. */
  exitCode: number;
  /** Duration in ms. */
  durationMs: number;
}

export interface SolverRun extends SolverOutput {}

/** Spawn a solver, pipe `stdin` (settling early-exit EPIPE), and collect output. */
export function runBinary(
  command: string,
  args: readonly string[],
  stdin: string | undefined,
  timeoutMs: number,
  label: string
): Promise<SolverRun> {
  const startTs = Date.now();
  return new Promise((resolve, reject) => {
    const child = spawn(command, [...args], { timeout: timeoutMs });
    let stdout = '';
    let stderr = '';

    child.stdout.on('data', (data) => {
      stdout += data.toString();
    });
    child.stderr.on('data', (data) => {
      stderr += data.toString();
    });
    child.on('error', (err) => {
      reject(new SenarsError(`${label} spawn error: ${err.message}`, 'OPERATION_ERROR'));
    });
    child.on('close', (code) => {
      resolve({ stdout, stderr, exitCode: code ?? -1, durationMs: Date.now() - startTs });
    });

    if (stdin !== undefined) {
      child.stdin.on('error', () => undefined);
      child.stdin.write(stdin);
      child.stdin.end();
    }
  });
}

/** Probe a solver binary for availability. */
export async function isBinaryAvailable(
  command: string,
  args: readonly string[] = [],
  isOk: (code: number) => boolean = (code) => code === 0
): Promise<boolean> {
  try {
    return isOk((await runBinary(command, args, undefined, 5000, command)).exitCode);
  } catch {
    return false;
  }
}
