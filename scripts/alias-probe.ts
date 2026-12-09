#!/usr/bin/env tsx
/**
 * Alias probe (TODO16 §1.1/P1) — the module-resolution analogue of
 * `core:no-cognitive`, over the single declaration in
 * `scripts/lib/aliases.ts`:
 *
 *   1. Freshness: every generated table (`tsconfig.paths.json`,
 *      `ui/tsconfig.paths.json`, `vitest.aliases.ts`, `ui/vite.aliases.ts`)
 *      is byte-identical to the declaration's render. A hand edit to a
 *      generated table turns this red.
 *   2. Resolution: every declared alias target exists on disk. Deleting
 *      a target turns this red.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { allExactAliases, renderAliasTables } from './lib/aliases.ts';
import { ROOT } from './lib/core/root.ts';

const failures: string[] = [];

// 1. Freshness of generated tables.
for (const [rel, expected] of Object.entries(renderAliasTables())) {
  const abs = join(ROOT, rel);
  const current = existsSync(abs) ? readFileSync(abs, 'utf8') : undefined;
  if (current !== expected) {
    failures.push(`${rel}: stale generated table (run \`pnpm aliases:generate\`)`);
  }
}

// 2. Every declared target exists.
for (const { spec, target } of allExactAliases()) {
  if (!existsSync(join(ROOT, target))) {
    failures.push(`${spec}: missing target ${target}`);
  }
}

if (failures.length > 0) {
  console.error(`aliases:probe FAILED — ${failures.length} problem(s):`);
  for (const f of failures.slice(0, 40)) console.error(`  ${f}`);
  if (failures.length > 40) console.error(`  …and ${failures.length - 40} more`);
  process.exit(1);
}
console.log('aliases:probe ok — tables fresh from declaration, every target exists');
