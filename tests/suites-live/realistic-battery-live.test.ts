/**
 * Realistic-battery live subset (TODO21 area D): the 3-item live leg split
 * out of `tests/cli/realistic-battery.test.ts` into the full-only `suites-live` tier —
 * it runs under `pnpm verify:full`, not the fast lane, because the same
 * programs run at full length via `pnpm battery:realistic` (evidence lane)
 * and the subset asserts report integrity only (no pass floors — outcomes
 * are battery evidence, floors stay with the bot suites). The hermetic
 * classifier/presenter/driver tests stay in `tests/cli/realistic-battery.test.ts`.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { getSpawnedProgram, type SpawnedProgram } from '@senars/observe/programs';
import { runBattery } from '@senars/observe/run';
import { describe, expect, it } from 'vitest';

const MODEL = join(process.cwd(), '.models/gemma-4-E2B_q4_0-it.gguf');
const hasModel = existsSync(MODEL);
const modelEnv = { LM_PROVIDER: 'llamacpp-embedded', LM_LLAMACPP_MODEL: MODEL };

describe.skipIf(!hasModel)('realistic battery (live subset, integrity only)', () => {
  it(
    'tier0 subset items classify into the outcome taxonomy with excerpts and walls',
    async () => {
      const programs = await Promise.all([
        getSpawnedProgram('battery-arithmetic-word-form'),
        getSpawnedProgram('battery-memory-premise'),
        getSpawnedProgram('battery-false-premise'),
      ]);
      expect(programs.every(Boolean)).toBe(true);
      const report = await runBattery({
        programs: programs as SpawnedProgram[],
        modelLabel: MODEL,
        env: modelEnv,
      });
      expect(report.items).toHaveLength(3);
      for (const item of report.items) {
        expect(['correct', 'wrong', 'empty', 'honest']).toContain(item.outcome);
        expect(typeof item.answerExcerpt).toBe('string');
        expect(item.wallsMs).toBeGreaterThan(0);
        if (item.outcome === 'correct' || item.outcome === 'honest') expect(item.failureClass).toBeNull();
        else expect(item.failureClass).toBeTruthy();
      }
      expect(report.summary.items).toBe(3);
    },
    // 3 sequential programs × 300s declared drive budget + overhead (S64):
    // the drive timeout bounds each program whole, so this sum is the bound.
    1_020_000
  );
});
