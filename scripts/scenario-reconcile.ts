#!/usr/bin/env tsx
/**
 * scenario:reconcile (TODO17 §1.1/P6) — program ↔ journey ↔ spawned-test
 * reconciliation as a permanent gate. See scripts/lib/scenario-reconciliation.ts.
 */
import { reconcileScenarios } from './lib/scenario-reconciliation.ts';
import { ROOT } from './lib/core/root.ts';

const result = reconcileScenarios(ROOT);
const c = result.counts;
console.log(
  `scenario:reconcile — ${c.programs} spawned programs (${c.journeyPrograms} journey-claimed), ` +
    `${c.cliSpawnedFiles} spawned + ${c.cliUnitFiles} unit tests/cli files, ` +
    `journey hand-check sites ${c.journeyCheckSites}, expectExit0 sites ${c.journeyExpectExit0Sites}`
);
if (result.violations.length > 0) {
  console.error(`scenario:reconcile FAILED (${result.violations.length}):`);
  for (const v of result.violations) console.error(`  ${v}`);
  process.exit(1);
}
