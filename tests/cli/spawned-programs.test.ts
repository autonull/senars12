/**
 * Spawned-program tests — every program declared in `observe/programs.json`
 * spawns its surface and is judged by the shared criteria, as ordinary
 * suites-tier tests (TODO17 S4: the standalone dogfood runner/receipts were
 * dissolved into the test system). Programs with dedicated suites below
 * still run here except `bot-chat`: model-variance (s1–s3 receipts) makes it
 * unjudgeable on a fixed window, and `bot-command.test.ts` owns its surface.
 * Model-needing programs skip when no local model file is present.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { getSpawnedProgram, listSpawnedPrograms } from '@senars/observe/programs';
import { runSpawnedProgram } from '@senars/observe/run';
import { describe, expect, it } from 'vitest';

const MODEL = join(process.cwd(), '.models/gemma-4-E2B_q4_0-it.gguf');
const hasModel = existsSync(MODEL);
const modelEnv = { LM_PROVIDER: 'llamacpp-embedded', LM_LLAMACPP_MODEL: MODEL };

const PROGRAMS = [
  'bot-no-model',
  'serve-http-health',
  'run-no-model-warning',
  'doctor-guidance',
  'logic-help-example',
  'model-pull-no-ollama',
  'doctor-status-verbose',
  'doctor-report-full',
  'memory-export',
  'logic-convert',
  'logic-check-missing',
  'model-remove-no-ollama',
  'model-list-no-ollama',
  'fetch-model-offline',
  'serve-agent-no-lm-warning',
  'run-with-model-no-warning',
  'serve-ws-boot',
  'serve-mcp-boot',
  'root-help',
  'root-version',
  'completion-bash',
  'demo-list',
  'config-list',
  'doctor-status',
  'model-list',
  'observe-list',
  'logic-prove-help',
  'logic-convert-help',
  'setup-no-model',
] as const;

/** Declared programs owned by a dedicated suite instead of this generic set. */
const EXCLUDED = [
  'bot-chat',
  'model-benchmark-arithmetic',
  'model-benchmark-taxonomy',
  'battery-everyday-fact',
  'battery-arithmetic-word-form',
  'battery-arithmetic-percent',
  'battery-instruction-backwards',
  'battery-instruction-colours',
  'battery-memory-premise',
  'battery-premise-deduction',
  'battery-false-premise',
  'battery-unanswerable',
  'battery-coding-output',
  'battery-summarise-passage',
  'battery-planning-fit',
  'battery-translate-french',
  'battery-tool-use-search-facts',
  'battery-memory-long-multiturn',
  'battery-planning-multileg',
  'battery-summarise-depth',
  'battery-coding-expression',
] as const;

/** `requiresModel` programs (per observe/programs.json) gated on the model file. */
const MODEL_PROGRAMS = new Set(['serve-http-health', 'run-with-model-no-warning']);

describe('spawned programs (declared set)', () => {
  it('manifest matches the declaration — no program born untested', async () => {
    const declared = (await listSpawnedPrograms()).map((p) => p.name);
    expect([...PROGRAMS, ...EXCLUDED].sort()).toEqual([...declared].sort());
  });

  for (const name of PROGRAMS) {
    const test = MODEL_PROGRAMS.has(name) ? it.skipIf(!hasModel) : it;
    test(name, async () => {
      const program = await getSpawnedProgram(name);
      expect(program, `${name} program declared`).toBeDefined();
      const run = await runSpawnedProgram(
        program!,
        MODEL_PROGRAMS.has(name) ? { env: modelEnv } : undefined
      );
      expect(run.passed, `${name}: ${JSON.stringify(run.result.criteria_results)}`).toBe(true);
    }, 240_000);
  }
});
