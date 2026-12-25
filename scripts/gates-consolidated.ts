#!/usr/bin/env tsx
/**
 * Consolidated Gates — runs grouped gate checks.
 *
 * Replaces 45+ individual gates with ~8 consolidated gates + preservation.
 * Groups:
 *   1. check — typecheck, lint, grammar, deps (static analysis)
 *   2. architecture — import:boundary, one:oracle, core:no-lm, memory:ports,
 *      attention:write-surface, proposal:protocol, dispatch:no-wildcard,
 *      rules:loaded-data, control-budgets, replay:proposal, resource:policy,
 *      cycle:no-provider, rule:has-fallback, gates:one-cycle-path,
 *      induction:inventory, config:model-matrix
 *   3. terms — terms:canonical, answer:no-fabrication, relevance:measured,
 *      terms:no-bool-task, narsese:literals
 *   4. exports — exports:audit, exports:check, exports:barrels
 *   5. e2e — e2e:pipeline, persistence:replay, derivation:verifiable,
 *      reward:policy-only, derivation:clean, egress:invariant
 *   7. schema — schema:drift, generated:artifacts, docs:drift
 *   8. tests — test:unit, test:determinism, test:hermetic, test:load-sensitive
 *   9. capability — capability:gate (preservation gate)
 */

import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './lib/core/root.ts';
import { GATE_GROUPS, type GateGroup } from './lib/core/gates.ts';


function runScript(script: string): { success: boolean; output: string; ms: number } {
  const started = performance.now();
  const result = spawnSync('pnpm', ['run', script], {
    cwd: ROOT,
    stdio: 'pipe',
    shell: process.platform === 'win32',
    // A relative TSX_TSCONFIG_PATH from the outer `tsx --tsconfig` breaks
    // nested scripts that run from another cwd (e.g. ui's prebuild).
    env: { ...process.env, TSX_TSCONFIG_PATH: undefined },
    // Default 1MB maxBuffer truncates noisy gate output and masks the real
    // failure (TODO17 flake census: s14 config:model-matrix empty-output).
    maxBuffer: 16 * 1024 * 1024,
  });
  const failureDetail =
    result.status === 0
      ? ''
      : `\n[exit=${result.status} signal=${result.signal ?? 'none'} error=${result.error?.message ?? 'none'}]`;
  return {
    success: result.status === 0,
    output: (result.stdout?.toString() ?? '') + (result.stderr?.toString() ?? '') + failureDetail,
    ms: performance.now() - started,
  };
}

function runGroup(group: GateGroup): boolean {
  console.log(`\n🔍 Running gate group: ${group.name}`);
  console.log(`   ${group.description}`);
  console.log(`   Scripts: ${group.scripts.join(', ')}`);

  let allPassed = true;
  for (const script of group.scripts) {
    // Check if script exists in package.json
    const pkgPath = join(ROOT, 'package.json');
    const pkg = JSON.parse(readFileSync(pkgPath, 'utf-8'));
    if (!pkg.scripts?.[script]) {
      console.log(`   ⚠️  ${script}: not found in package.json, skipping`);
      continue;
    }

    process.stdout.write(`   ▶ ${script}... `);
    const result = runScript(script);
    const secs = (result.ms / 1000).toFixed(1);
    if (result.success) {
      console.log(`✅ (${secs}s)`);
    } else {
      console.log(`❌ (${secs}s)`);
      console.log(`      ${result.output.split('\n').slice(0, 3).join('\n      ')}`);
      allPassed = false;
    }
  }

  return allPassed;
}

function main() {
  const args = process.argv.slice(2);
  const targetGroup = args[0];

  console.log('╔══════════════════════════════════════════════════════════════╗');
  console.log('║          CONSOLIDATED GATES — ~8 + preservation              ║');
  console.log('╚══════════════════════════════════════════════════════════════╝');

  let allPassed = true;

  if (targetGroup) {
    const group = GATE_GROUPS.find((g) => g.name === targetGroup);
    if (!group) {
      console.error(`Unknown gate group: ${targetGroup}`);
      console.error(`Available groups: ${GATE_GROUPS.map((g) => g.name).join(', ')}`);
      process.exit(1);
    }
    allPassed = runGroup(group);
  } else {
    // Run all groups
    for (const group of GATE_GROUPS) {
      const passed = runGroup(group);
      allPassed = allPassed && passed;
    }
  }

  console.log('\n╔══════════════════════════════════════════════════════════════╗');
  if (allPassed) {
    console.log('║  ✅ ALL GATE GROUPS PASSED                                    ║');
  } else {
    console.log('║  ❌ SOME GATE GROUPS FAILED                                   ║');
  }
  console.log('╚══════════════════════════════════════════════════════════════╝');

  process.exit(allPassed ? 0 : 1);
}

main();
