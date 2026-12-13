/**
 * Model-benchmark live items (TODO21 area D): the frozen-item live legs
 * split out of `tests/cli/model-benchmark.test.ts` into the full-only `suites-live`
 * tier — they run under `pnpm verify:full`, not the fast lane, because
 * `pnpm model:benchmark` runs the same frozen items at full repeats
 * (evidence lane) and these legs assert report integrity only (no pass
 * floors — under load the needle-wait cap can expire before generation
 * lands, N2 class; the deterministic arithmetic floor is gated by
 * bot-command). The hermetic scoring tests stay in
 * `tests/cli/model-benchmark.test.ts`.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { getSpawnedProgram } from '@senars/observe/programs';
import { runModelBenchmark } from '@senars/observe/run';
import { describe, expect, it } from 'vitest';

const MODEL = join(process.cwd(), '.models/gemma-4-E2B_q4_0-it.gguf');
const hasModel = existsSync(MODEL);
const modelEnv = { LM_PROVIDER: 'llamacpp-embedded', LM_LLAMACPP_MODEL: MODEL };

describe.skipIf(!hasModel)('model benchmark (live, frozen items)', () => {
  it(
    'arithmetic item records its variance (floor gated by bot-command — N2 class)',
    async () => {
      const program = await getSpawnedProgram('model-benchmark-arithmetic');
      const report = await runModelBenchmark({
        programs: [program!],
        repeats: 1,
        modelLabel: MODEL,
        env: modelEnv,
      });
      const item = report.items[0]!;
      expect(item.name).toBe('model-benchmark-arithmetic');
      expect(item.repeats).toBe(1);
      expect(item.passes).toBeLessThanOrEqual(1);
      expect(item.wallsMs).toHaveLength(1);
      expect(item.criteriaResults).toHaveLength(1);
    },
    600_000
  );

  it(
    'taxonomy item records its variance (no pass floor — N2 class)',
    async () => {
      const program = await getSpawnedProgram('model-benchmark-taxonomy');
      const report = await runModelBenchmark({
        programs: [program!],
        repeats: 1,
        modelLabel: MODEL,
        env: modelEnv,
      });
      const item = report.items[0]!;
      expect(item.name).toBe('model-benchmark-taxonomy');
      expect(item.repeats).toBe(1);
      expect(item.passes).toBeLessThanOrEqual(1);
      expect(item.wallsMs).toHaveLength(1);
    },
    // Declared drive budget is 600s; margin covers recorder/verdict (S64).
    660_000
  );
});
