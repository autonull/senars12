#!/usr/bin/env tsx
/**
 * G9 frozen model benchmark (TODO19 §7.2): runs every declared
 * `model-benchmark-*` spawned program `repeats` times against a local model
 * and writes the variance report (per-item passes, walls, criteria).
 *
 *   pnpm tsx scripts/model-benchmark.ts [--model <gguf>] [--repeats N]
 *                                       [--out <report.json>]
 *
 * Defaults: model `.models/gemma-4-E2B_q4_0-it.gguf`, repeats 3, report
 * `benchmarks/model-benchmark-report.json`. Exit 0 when the report was
 * produced (variance is data; the arithmetic floor gate lives in
 * tests/suites-live/model-benchmark-live.test.ts).
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { listSpawnedPrograms } from '@senars/observe/programs';
import { MODEL_BENCHMARK_PREFIX, runModelBenchmark } from '@senars/observe/run';
import { ROOT } from './lib/core/root.ts';

const arg = (flag: string): string | undefined => {
  const at = process.argv.indexOf(flag);
  return at >= 0 ? process.argv[at + 1] : undefined;
};

const model = arg('--model') ?? join(ROOT, '.models/gemma-4-E2B_q4_0-it.gguf');
if (!existsSync(model)) {
  console.error(`model-benchmark: model not found: ${model} (pass --model <gguf>)`);
  process.exit(2);
}
const repeats = Number(arg('--repeats') ?? 3);
const out = arg('--out') ?? join(ROOT, 'benchmarks/model-benchmark-report.json');

const programs = (await listSpawnedPrograms()).filter((p) => p.name.startsWith(MODEL_BENCHMARK_PREFIX));
if (!programs.length) {
  console.error('model-benchmark: no declared model-benchmark-* programs');
  process.exit(2);
}

const report = await runModelBenchmark({
  programs,
  repeats,
  modelLabel: model,
  env: { LM_PROVIDER: 'llamacpp-embedded', LM_LLAMACPP_MODEL: model },
});

mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, `${JSON.stringify(report, null, 2)}\n`);
for (const item of report.items) {
  console.log(
    `${item.name}: ${item.passes}/${item.repeats} passed (walls ${item.wallsMs.join(', ')}ms)`
  );
}
console.log(`model-benchmark: ${report.summary.totalPasses}/${report.summary.totalRuns} overall -> ${out}`);
