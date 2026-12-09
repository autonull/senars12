#!/usr/bin/env tsx
/**
 * `pnpm verify` — the one verification command (TODO16 §1.5, amended
 * session 5: tests-first).
 *
 * Default lane ("fast"): the test tiers in `TEST_TIERS` (running the
 * tests is the correctness evidence) plus the cheap structural gates
 * tests cannot see (`fast` gates: exports, capability preservation).
 * Heavy/special-evidence tiers (e2e lifecycle, demo browsers,
 * load-sensitive parity, ui typecheck) and benches are full-lane only.
 * `pnpm verify:full` (`--full`) additionally runs every static gate
 * and the bench tiers — the pre-commit / release lane. `pnpm gates`
 * remains the standalone static-lane command.
 *
 * Execution: independent steps run in a bounded parallel pool
 * (`VERIFY_JOBS`, default 2); `exclusive` steps (load-sensitive,
 * e2e, determinism/hermetic, real-LM benches) run alone, serially —
 * their results would flake under contention. Every step is timed;
 * the summary lists failures and the slowest steps. All steps always
 * run (failures collected, never short-circuited, nothing skipped
 * silently).
 */
import { spawn } from 'node:child_process';
import { ACTIVE_GATES, TEST_TIERS, type Gate, type TestTier } from './lib/core/gates.ts';
import { ROOT } from './lib/core/root.ts';

const FULL = process.argv.includes('--full');
const JOBS = Math.max(1, Number.parseInt(process.env.VERIFY_JOBS ?? '2', 10) || 2);

interface Step {
  readonly label: string;
  readonly command: readonly string[];
  readonly exclusive: boolean;
}

const gateStep = (gate: Gate): Step => ({
  label: `gate:${gate.name}`,
  command: gate.command,
  exclusive: false,
});
const tierStep = (tier: TestTier): Step => ({
  label: `tier:${tier.name}`,
  command: tier.command,
  exclusive: tier.exclusive ?? false,
});

const fastSteps: Step[] = [
  ...ACTIVE_GATES.filter((g) => g.fast).map(gateStep),
  ...TEST_TIERS.filter((t) => !t.bench && !t.full).map(tierStep),
];
const allSteps: Step[] = [...ACTIVE_GATES.map(gateStep), ...TEST_TIERS.map(tierStep)];
const steps = FULL ? allSteps : fastSteps;

interface StepResult {
  readonly label: string;
  readonly ok: boolean;
  readonly ms: number;
}

const runStep = (step: Step): Promise<StepResult> =>
  new Promise((resolve) => {
    const started = performance.now();
    const child = spawn(step.command[0]!, step.command.slice(1), {
      cwd: ROOT,
      shell: process.platform === 'win32',
    });
    const chunks: Buffer[] = [];
    child.stdout?.on('data', (d: Buffer) => chunks.push(d));
    child.stderr?.on('data', (d: Buffer) => chunks.push(d));
    child.on('error', (err) => {
      const ms = performance.now() - started;
      console.log(`\n─── ❌ ${step.label} — could not start: ${err.message}`);
      resolve({ label: step.label, ok: false, ms });
    });
    child.on('close', (code) => {
      const ms = performance.now() - started;
      const ok = code === 0;
      console.log(
        `\n─── ${ok ? '✅' : '❌'} ${step.label} (${(ms / 1000).toFixed(1)}s): ${step.command.join(' ')}`
      );
      process.stdout.write(Buffer.concat(chunks).toString('utf8'));
      resolve({ label: step.label, ok, ms });
    });
  });

const runPool = async (pool: Step[], jobs: number): Promise<StepResult[]> => {
  const results: StepResult[] = [];
  let next = 0;
  const workers = Array.from({ length: Math.min(jobs, pool.length) }, async () => {
    for (;;) {
      const step = pool[next++];
      if (!step) return;
      results.push(await runStep(step));
    }
  });
  await Promise.all(workers);
  return results;
};

console.log(
  `verify (${FULL ? 'full' : 'fast'} lane, ${steps.length} steps, jobs=${JOBS}): ${steps.map((s) => s.label).join(' ')}`
);

const startedAll = performance.now();
const results: StepResult[] = [
  ...(await runPool(
    steps.filter((s) => !s.exclusive),
    JOBS
  )),
  ...(await runPool(
    steps.filter((s) => s.exclusive),
    1
  )),
];

const failures = results.filter((r) => !r.ok);
const slowest = [...results].sort((a, b) => b.ms - a.ms).slice(0, 10);
console.log(`\nverify summary (${((performance.now() - startedAll) / 1000).toFixed(1)}s total):`);
if (failures.length === 0) {
  console.log('  all steps green');
} else {
  for (const f of failures) console.log(`  FAIL ${f.label} (${(f.ms / 1000).toFixed(1)}s)`);
}
console.log('  slowest:');
for (const s of slowest) console.log(`    ${(s.ms / 1000).toFixed(1)}s ${s.label}`);
process.exit(failures.length === 0 ? 0 : 1);
