/**
 * TODO17 P4 funnel — help-examples audit legs. `doctor status --verbose`,
 * `doctor report --full`, and `memory export` are all `--help` examples that
 * crashed at runtime (LM_TASKS imported from the wrong root; nar.concepts
 * dereferenced on a NAR that exposes nar.memory). Converged onto the shared
 * programs (TODO17 §1.1 bulk migration): programs judge, tests spawn.
 */
import { describe, expect, it } from 'vitest';
import { getSpawnedProgram } from '@senars/observe/programs';
import { runSpawnedProgram } from '@senars/observe/run';

async function runProgram(name: string) {
  const program = await getSpawnedProgram(name);
  expect(program, `${name} program declared`).toBeDefined();
  return runSpawnedProgram(program!);
}

describe('doctor/memory help examples (spawned)', () => {
  it('doctor status --verbose exits clean', async () => {
    const run = await runProgram('doctor-status-verbose');
    expect(run.passed, JSON.stringify(run.result.criteria_results)).toBe(true);
  }, 240_000);

  it('doctor report --full exits clean', async () => {
    const run = await runProgram('doctor-report-full');
    expect(run.passed, JSON.stringify(run.result.criteria_results)).toBe(true);
  }, 240_000);

  it('memory export exits clean', async () => {
    const run = await runProgram('memory-export');
    expect(run.passed, JSON.stringify(run.result.criteria_results)).toBe(true);
  }, 240_000);
});
