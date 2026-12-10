import { describe, expect, it } from 'vitest';
import { getSpawnedProgram } from '@senars/observe/programs';
import { runSpawnedProgram } from '@senars/observe/run';

/** CLI-level regressions converged onto the shared logic programs
 * (TODO17 §1.1): convert flag handling, fictional --help examples, and the
 * missing-file remedy (P4 error-legibility). Programs judge; tests spawn. */
async function runProgram(name: string) {
  const program = await getSpawnedProgram(name);
  expect(program, `${name} program declared`).toBeDefined();
  return runSpawnedProgram(program!);
}

describe('senars logic CLI (spawned)', () => {
  it('convert --to json parses narsese input', async () => {
    const run = await runProgram('logic-convert');
    expect(run.passed, JSON.stringify(run.result.criteria_results)).toBe(true);
  }, 180_000);

  it('check with a missing file names the remedy (TODO17 P4 error-legibility)', async () => {
    const run = await runProgram('logic-check-missing');
    expect(run.result.exitCode).not.toBe(0);
    expect(run.passed, JSON.stringify(run.result.criteria_results)).toBe(true);
  }, 180_000);

  it('prove runs the --help example program/goal', async () => {
    const run = await runProgram('logic-help-example');
    expect(run.passed, JSON.stringify(run.result.criteria_results)).toBe(true);
  }, 180_000);
});
