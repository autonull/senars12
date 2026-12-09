#!/usr/bin/env tsx
/**
 * Run every active gate in `lib/gates.ts` — the fix for the reason the docs-drift
 * gate sat red for a whole pass of TODO28 without being noticed. A gate listed in
 * `SUSPENDED_GATES` keeps its script but is skipped here.
 *
 * Gates are run in order and the run stops at the first failure, so the first
 * thing on screen is the thing that broke. `--tier slow` adds the two slower
 * tiers on top of the gate tier.
 *
 * The second thing this does is enforce ADR 0011: GitHub CI is retired and
 * nothing runs on GitHub — `pnpm verify` (this registry) is the only gate
 * runner. A workflow file reappearing under `.github/workflows` fails here.
 * The registry is the single declaration; `pnpm verify` executes it whole.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parseFlags } from '@senars/util/cli';
import { ACTIVE_GATES, missingGateScripts } from './lib/core/gates.ts';
import { ROOT } from './lib/core/root.ts';

const includeSlow = parseFlags().str('--tier', '') === 'slow';
const gates = ACTIVE_GATES.filter((gate) => includeSlow || gate.tier === 'gate');

const manifest = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as {
  scripts?: Record<string, string>;
};
const missing = missingGateScripts(manifest.scripts ?? {});
if (missing.length > 0) {
  console.error(`gates: no pnpm script for ${missing.join(', ')}`);
  process.exit(1);
}

// ADR 0011: CI retired — local verify is the only runner. Any workflow
// file under .github/workflows/ is a regression this check exists to bite.
const workflowsDir = join(ROOT, '.github/workflows');
if (existsSync(workflowsDir) && readdirSync(workflowsDir).length > 0) {
  console.error(
    `gates: .github/workflows present (${readdirSync(workflowsDir).join(', ')}) — CI is retired (ADR 0011); remove them`
  );
  process.exit(1);
}

for (const [index, gate] of gates.entries()) {
  console.log(`\n─── [${index + 1}/${gates.length}] ${gate.name}`);
  const { status, error } = spawnSync(gate.command[0]!, gate.command.slice(1), {
    cwd: ROOT,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  if (error) {
    console.error(`gates: ${gate.name} could not start — ${error.message}`);
    process.exit(1);
  }
  if (status !== 0) {
    console.error(`\ngates: FAILED at ${gate.name} (${gates.length - index - 1} not run)`);
    process.exit(status ?? 1);
  }
}

console.log('\ngates: all green');
