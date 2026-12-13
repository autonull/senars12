#!/usr/bin/env tsx
/**
 * Search-crutch audit (TODO21 area E): offline measurement hygiene over the
 * saved battery reports in `benchmarks/realistic-battery-*.json`. Search
 * stays in the product path as-is; this audit only keeps benchmark credit
 * honest (S42 directive: search-backed conversions are flagged, never
 * credited as capability). Prints per-provider invocation/outcome rows,
 * provider-zero counts, and per-item search-backed correct counts.
 *
 *   pnpm search:audit
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { auditSearchCrutch, type BatteryReport } from '@senars/observe/run';
import { ROOT } from './lib/core/root.ts';

const benchDir = join(ROOT, 'benchmarks');
const files = readdirSync(benchDir)
  .filter((f) => /^realistic-battery-.+\.json$/.test(f))
  .sort();
const reports = files.map(
  (f) => JSON.parse(readFileSync(join(benchDir, f), 'utf8')) as BatteryReport
);
const audit = auditSearchCrutch(reports);

console.log(
  `search-crutch audit: ${audit.reports} report(s), ${audit.items} items ` +
    `(${audit.recorded} recorded, ${audit.unrecorded} pre-recording era)`
);
console.log(
  `  search invoked: ${audit.invoked}/${audit.recorded} recorded items; ` +
    `correct: ${audit.correct}, of which search-backed (invoked with results): ${audit.correctSearchBacked}`
);
console.log('  by provider (invoked rows):');
for (const p of audit.byProvider)
  console.log(`    ${p.provider}: rows=${p.rows} correct=${p.correct} empty=${p.empty}`);
console.log(`  provider-zero rows: ${JSON.stringify(audit.providerZero)}`);
console.log('  items with search-backed correct outcomes:');
const flagged = audit.byItem.filter((i) => i.correctSearchBacked > 0);
if (flagged.length === 0) console.log('    (none)');
for (const i of flagged)
  console.log(
    `    ${i.name}: correct=${i.correct} searchBacked=${i.correctSearchBacked} of ${i.items} items`
  );
