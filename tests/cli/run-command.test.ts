import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { getSpawnedProgram } from '@senars/observe/programs';
import { runSpawnedProgram } from '@senars/observe/run';

/** `senars run --profile agent` warned "no LM configured" whenever WebUI was
 * off — never checking actual availability (embedded discovery included).
 * Spawned regression converged onto the shared run programs (TODO17 §1.1):
 * the test spawns via the one executor, the program judges. */
async function runProgram(name: string, env?: Record<string, string | undefined>) {
  const program = await getSpawnedProgram(name);
  expect(program, `${name} program declared`).toBeDefined();
  return runSpawnedProgram(program!, { env });
}

// Both programs declare a 180s drive budget; test timeouts carry margin
// over it for recorder/verdict overhead (S63/S64 audit).
describe('senars run --profile agent LM warning (spawned)', () => {
  it('warns with fetch:model guidance when no LM is available', async () => {
    const run = await runProgram('run-no-model-warning');
    expect(run.passed, JSON.stringify(run.result.criteria_results)).toBe(true);
  }, 240_000);

  it.skipIf(!existsSync(join(process.cwd(), '.models/Qwen3.5-0.8B-Q4_0.gguf')))(
    'does not warn when the embedded model is available',
    async () => {
      // Vitest workers may carry SENARS_DISABLE_MODEL_DISCOVERY from suite
      // setup; the equipped leg must explicitly re-enable discovery.
      const run = await runProgram('run-with-model-no-warning', {
        SENARS_DISABLE_MODEL_DISCOVERY: undefined,
      });
      expect(run.passed, JSON.stringify(run.result.criteria_results)).toBe(true);
    },
    240_000
  );
});
