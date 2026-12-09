#!/usr/bin/env tsx
/**
 * `pnpm verify` (TODO16 §1.5/P1) — the one verification command.
 *
 * Runs the gate registry (`ACTIVE_GATES`, i.e. what `pnpm gates` runs)
 * plus every declared test tier (`TEST_TIERS`: contracts, integration,
 * e2e, cognitive, conversational, demo, nar/e2e, obligations, kernel,
 * complexity, integrity), collecting failures instead of stopping at
 * the first — a partial verify prints every red by name. Known-red
 * ledger (R10 load-sensitive parity) reports as FAIL until P8 zeroes
 * it; nothing is skipped silently.
 */
import { spawnSync } from 'node:child_process';
import { ACTIVE_GATES, TEST_TIERS } from './lib/core/gates.ts';
import { ROOT } from './lib/core/root.ts';

const run = (name: string, command: readonly string[]): boolean => {
  console.log(`\n─── ${name}: ${command.join(' ')}`);
  const { status, error } = spawnSync(command[0]!, command.slice(1), {
    cwd: ROOT,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  if (error) {
    console.error(`verify: ${name} could not start — ${error.message}`);
    return false;
  }
  return status === 0;
};

const failures: string[] = [];
for (const gate of ACTIVE_GATES) {
  if (!run(`gate:${gate.name}`, gate.command)) failures.push(gate.name);
}
for (const tier of TEST_TIERS) {
  if (!run(`tier:${tier.name}`, tier.command)) failures.push(`tier:${tier.name}`);
}

console.log('\nverify summary:');
if (failures.length === 0) {
  console.log('  all gates + tiers green');
} else {
  for (const f of failures) console.log(`  FAIL ${f}`);
}
process.exit(failures.length === 0 ? 0 : 1);
