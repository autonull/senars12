/**
 * U7 no-model / no-credentials first-run legs (TODO16 P13) — every leg
 * must fail loud with the remedy named, never a stack trace or a silent
 * half-service. Converged onto the shared programs (TODO17 §1.1 bulk
 * migration): the tests spawn via the one executor, the programs judge
 * remedy + no-stack-trace criteria. Ollama legs point at a closed port
 * (program env) so they stay hermetic.
 */
import { describe, expect, it } from 'vitest';
import { getSpawnedProgram } from '@senars/observe/programs';
import { runSpawnedProgram } from '@senars/observe/run';

async function runProgram(name: string) {
  const program = await getSpawnedProgram(name);
  expect(program, `${name} program declared`).toBeDefined();
  return runSpawnedProgram(program!);
}

// Test timeouts exceed the declared program timeoutMs (the drive budget)
// with margin for recorder/verdict overhead — a timeout equal to the
// drive budget kills the test mid-drive under load (S63/S64 audit).
describe('U7 — no-model guidance legs', () => {
  it('model pull without ollama names the remedy and exits non-zero', async () => {
    const run = await runProgram('model-pull-no-ollama');
    expect(run.result.exitCode).not.toBe(0);
    expect(run.passed, JSON.stringify(run.result.criteria_results)).toBe(true);
  }, 240_000);

  it('model remove without ollama names the remedy and exits non-zero', async () => {
    const run = await runProgram('model-remove-no-ollama');
    expect(run.result.exitCode).not.toBe(0);
    expect(run.passed, JSON.stringify(run.result.criteria_results)).toBe(true);
  }, 180_000);

  it('model list without ollama reports the unreachable remedy', async () => {
    const run = await runProgram('model-list-no-ollama');
    expect(run.passed, JSON.stringify(run.result.criteria_results)).toBe(true);
  }, 180_000);

  it('fetch:model failure names the remedy (offline uri)', async () => {
    const run = await runProgram('fetch-model-offline');
    expect(run.passed, JSON.stringify(run.result.criteria_results)).toBe(true);
  }, 120_000);

  it('serve http --profile agent without LM warns before serving', async () => {
    const run = await runProgram('serve-agent-no-lm-warning');
    expect(run.passed, JSON.stringify(run.result.criteria_results)).toBe(true);
  }, 240_000);
});
