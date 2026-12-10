#!/usr/bin/env tsx
/**
 * Dogfood runner (TODO17 P2/P3) — executes spawned-surface programs declared
 * in `observe/programs.json` through the one observe executor: record →
 * judge (tools validators) → verdict → receipt under `docs/dogfood/<program>/`.
 *
 * Usage: pnpm dogfood [program ...]   (no args = all declared programs)
 * Exit 1 when any executed program fails a criterion. Programs whose model
 * leg cannot run here are reported SKIPPED with the reason, never silently.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { listSpawnedPrograms } from '@senars/observe/programs';
import { runSpawnedProgram } from '@senars/observe/run';
import { ROOT } from './lib/core/root.ts';

const MODEL = join(ROOT, '.models/Qwen3.5-0.8B-Q4_0.gguf');
const modelEnv = existsSync(MODEL)
  ? { LM_PROVIDER: 'llamacpp-embedded', LM_LLAMACPP_MODEL: MODEL }
  : undefined;

const wanted = process.argv.slice(2);
const programs = (await listSpawnedPrograms()).filter(
  (p) => wanted.length === 0 || wanted.includes(p.name)
);
if (programs.length === 0) {
  console.error(`dogfood: no programs matched ${JSON.stringify(wanted)}`);
  process.exit(2);
}

let failed = 0;
for (const program of programs) {
  const needsModel = program.name === 'bot-chat' || program.name === 'serve-http-health';
  if (needsModel && !modelEnv) {
    console.log(`[dogfood] ${program.name} SKIPPED (no local model at .models/)`);
    continue;
  }
  const run = await runSpawnedProgram(program, {
    receiptDir: join(ROOT, 'docs/dogfood', program.name),
    env: needsModel ? modelEnv : undefined,
  });
  const criteria = Object.entries(run.result.criteria_results)
    .map(([k, v]) => `${k}=${String(v)}`)
    .join(' ');
  console.log(
    `[dogfood] ${program.name} ${run.passed ? 'PASS' : 'FAIL'} runId=${run.runId} digest=${run.eventDigest} exit=${run.result.exitCode} walls=${JSON.stringify(run.walls)} criteria=[${criteria}] receipt=${run.receiptPath ?? 'none'}`
  );
  if (!run.passed) failed++;
}
process.exit(failed === 0 ? 0 : 1);
