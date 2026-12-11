/**
 * G9 frozen model benchmark (TODO19 §7.2): declared spawned programs whose
 * names carry the `model-benchmark-` prefix are the frozen set; each runs
 * `repeats` times through the one spawned-program substrate and the report
 * records per-item passes + walls — variance is data here, not a verdict.
 * The dedicated suite owns the floor items; this runner is the on-demand
 * measurement (scripts/model-benchmark.ts), never a Tier-0 gate by itself.
 */
import type { SpawnedProgram } from '../programs.js';
import { runSpawnedProgram, type SpawnedRunOptions, type SpawnedRunResult } from './spawned.js';

export const MODEL_BENCHMARK_PREFIX = 'model-benchmark-';

export interface BenchmarkItemReport {
  name: string;
  repeats: number;
  passes: number;
  passRate: number;
  wallsMs: number[];
  criteriaResults: Array<Record<string, unknown>>;
}

export interface ModelBenchmarkReport {
  generatedAt: string;
  model: string;
  items: BenchmarkItemReport[];
  summary: { items: number; repeats: number; totalRuns: number; totalPasses: number; passRate: number };
}

export interface ModelBenchmarkOptions {
  programs: SpawnedProgram[];
  repeats?: number;
  modelLabel?: string;
  env?: Record<string, string | undefined>;
  /** Injection seam for hermetic scoring tests; defaults to the real substrate. */
  drive?: (program: SpawnedProgram, opts: SpawnedRunOptions) => Promise<SpawnedRunResult>;
}

export async function runModelBenchmark(options: ModelBenchmarkOptions): Promise<ModelBenchmarkReport> {
  const repeats = options.repeats ?? 3;
  if (!Number.isInteger(repeats) || repeats < 1) {
    throw new Error(`model benchmark repeats must be a positive integer, got ${repeats}`);
  }
  const drive = options.drive ?? runSpawnedProgram;
  const items: BenchmarkItemReport[] = [];
  for (const program of options.programs) {
    const wallsMs: number[] = [];
    const criteriaResults: Array<Record<string, unknown>> = [];
    let passes = 0;
    for (let i = 0; i < repeats; i++) {
      const run = await drive(program, options.env ? { env: options.env } : {});
      if (run.passed) passes++;
      wallsMs.push(run.walls.durationMs ?? 0);
      criteriaResults.push(run.result.criteria_results as Record<string, unknown>);
    }
    items.push({
      name: program.name,
      repeats,
      passes,
      passRate: passes / repeats,
      wallsMs,
      criteriaResults,
    });
  }
  const totalRuns = items.reduce((sum, item) => sum + item.repeats, 0);
  const totalPasses = items.reduce((sum, item) => sum + item.passes, 0);
  return {
    generatedAt: new Date().toISOString(),
    model: options.modelLabel ?? 'unknown',
    items,
    summary: {
      items: items.length,
      repeats,
      totalRuns,
      totalPasses,
      passRate: totalRuns ? totalPasses / totalRuns : 0,
    },
  };
}
