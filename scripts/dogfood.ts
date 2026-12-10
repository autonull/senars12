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
import { journalHeader } from './lib/journal-header.ts';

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
  const needsModel = program.requiresModel === true;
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
  // Generated journal header (TODO17 §1.3): paste-ready, numbers from the verdict.
  console.log(
    journalHeader({
      program: program.name,
      runId: run.runId,
      digest: run.eventDigest,
      rev: run.manifest.gitSha,
      exitCode: run.result.exitCode ?? 1,
      httpStatus: run.result.httpStatus,
      passed: run.passed,
      walls: run.walls,
    })
  );
  if (!run.passed) failed++;
}
process.exit(failed === 0 ? 0 : 1);
