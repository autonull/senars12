#!/usr/bin/env tsx
/**
 * journal:header (TODO17 §1.3/P6) — print generated journal headers from
 * dogfood receipts (docs/dogfood/<program>/receipt.json). Usage:
 * `pnpm journal:header [program ...]` (no args = all receipts, sorted).
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './lib/core/root.ts';
import { journalHeader, type DogfoodReceiptLike } from './lib/journal-header.ts';

const wanted = process.argv.slice(2);
const dir = join(ROOT, 'docs/dogfood');
if (!existsSync(dir)) {
  console.error('journal:header — no docs/dogfood receipts');
  process.exit(1);
}
const names = readdirSync(dir, { withFileTypes: true })
  .filter((e) => e.isDirectory())
  .map((e) => e.name)
  .filter((n) => wanted.length === 0 || wanted.includes(n))
  .sort();
for (const name of names) {
  const file = join(dir, name, 'receipt.json');
  if (!existsSync(file)) continue;
  const receipt = JSON.parse(readFileSync(file, 'utf8')) as DogfoodReceiptLike;
  console.log(journalHeader(receipt));
}
