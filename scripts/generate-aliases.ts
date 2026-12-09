#!/usr/bin/env tsx
/**
 * `pnpm aliases:generate` (TODO16 §1.1/P1) — regenerate every module
 * alias table from the single declaration in `scripts/lib/aliases.ts`.
 * `--check` exits 1 when a committed table is stale (used by the probe).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderAliasTables } from './lib/aliases.ts';
import { ROOT } from './lib/core/root.ts';

const check = process.argv.includes('--check');
const tables = renderAliasTables();
const stale: string[] = [];

for (const [rel, content] of Object.entries(tables)) {
  const abs = join(ROOT, rel);
  const current = exists(abs);
  if (check) {
    if (current !== content) stale.push(rel);
  } else {
    writeFileSync(abs, content);
    console.log(`aliases:generate wrote ${rel}`);
  }
}

function exists(abs: string): string | undefined {
  try {
    return readFileSync(abs, 'utf8');
  } catch {
    return undefined;
  }
}

if (stale.length > 0) {
  console.error(`aliases:generate --check FAILED — stale table(s): ${stale.join(', ')}`);
  console.error('Run `pnpm aliases:generate` and commit the result.');
  process.exit(1);
}
if (check) console.log('aliases:generate --check ok — tables fresh from declaration');
