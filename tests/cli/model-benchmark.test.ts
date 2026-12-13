/**
 * G9 model benchmark (TODO19 §7.2): frozen spawned programs scored per item
 * with recorded variance. Live items assert report integrity, not pass
 * floors: under system load the substrate's fixed 240s needle-wait cap can
 * expire before generation lands (S22 Tier-0 receipt, load 8.9 — N2 class),
 * and formalizer acceptance varies run to run. The deterministic arithmetic
 * floor already gates Tier-0 via bot-command's bot-chat item (same
 * MeTTa-grounded path, N13-S3); here passes are data. The live items
 * moved to `tests/suites-live/model-benchmark-live.test.ts` (full lane only, TODO21 area
 * D); this file hermetic-tests the scoring runner.
 */
import { getSpawnedProgram } from '@senars/observe/programs';
import {
  runModelBenchmark,
  type SpawnedRunResult,
} from '@senars/observe/run';
import { describe, expect, it } from 'vitest';

const fakeRun = (passed: boolean, durationMs = 10): SpawnedRunResult =>
  ({
    passed,
    walls: { durationMs },
    result: { criteria_results: { clean_exit: true, response_answers: passed } },
  }) as unknown as SpawnedRunResult;

describe('model benchmark runner (hermetic scoring)', () => {
  it('records per-item passes across repeats with walls and summary', async () => {
    const arithmetic = await getSpawnedProgram('model-benchmark-arithmetic');
    const taxonomy = await getSpawnedProgram('model-benchmark-taxonomy');
    expect(arithmetic, 'arithmetic benchmark program declared').toBeDefined();
    expect(taxonomy, 'taxonomy benchmark program declared').toBeDefined();

    const outcomes = [true, false, true, true, false, false]; // arith×3, then taxonomy×3
    let call = 0;
    const report = await runModelBenchmark({
      programs: [arithmetic!, taxonomy!],
      repeats: 3,
      modelLabel: 'stub-model',
      drive: async () => fakeRun(outcomes[call++] ?? true, 100 + call),
    });

    expect(report.model).toBe('stub-model');
    expect(report.items).toHaveLength(2);
    expect(report.items[0]).toMatchObject({ name: 'model-benchmark-arithmetic', passes: 2, repeats: 3 });
    expect(report.items[0]!.passRate).toBeCloseTo(2 / 3);
    expect(report.items[0]!.wallsMs).toHaveLength(3);
    expect(report.items[1]).toMatchObject({ name: 'model-benchmark-taxonomy', passes: 1, repeats: 3 });
    expect(report.summary).toMatchObject({ items: 2, repeats: 3, totalRuns: 6, totalPasses: 3 });
  });

  it('rejects repeats < 1 instead of recording an empty benchmark', async () => {
    await expect(runModelBenchmark({ programs: [], repeats: 0 })).rejects.toThrow(/repeats/);
  });
});
