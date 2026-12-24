#!/usr/bin/env tsx
/**
 * `complexity:budget` — kernel+terms LOC gate (TODO16 P8/R15, B6 re-entered).
 *
 * Fed by the same counting as `pnpm integrity` (simplicity/kernel-loc):
 * total budget 7926 (S0 audit) plus per-file caps at the current maxima,
 * so growth must be deliberate: raise the cap in the same commit, with
 * the reason. Was `echo disabled && exit 0` — a disabled gate is not a
 * disposition.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { ROOT } from './lib/core/root.ts';

const TOTAL_BUDGET = 7926;
const PER_FILE_CAPS: Readonly<Record<string, number>> = {
  'packages/kernel/src/step.ts': 700,
  'packages/kernel/src/reduce.ts': 650,
  'packages/kernel/src/truth-core.ts': 400,
  'packages/kernel/src/stamp.ts': 450,
  'packages/kernel/src/env.ts': 300,
};
const DEFAULT_PER_FILE_CAP = 300;

const tsFiles = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    return e.isDirectory() ? tsFiles(p) : e.name.endsWith('.ts') ? [p] : [];
  });

const locOf = (file: string): number => {
  const text = readFileSync(file, 'utf8');
  return text === '' ? 0 : text.split('\n').length - (text.endsWith('\n') ? 1 : 0);
};

const kernelDir = join(ROOT, 'packages/kernel/src');
const termsDir = join(ROOT, 'packages/terms/src');
const kernelFiles = tsFiles(kernelDir).filter((f) => !f.includes('/generated/'));
const total = kernelFiles.reduce((sum, f) => sum + locOf(f), 0);
const failures: string[] = [];

if (total > TOTAL_BUDGET) failures.push(`kernel LOC ${total} > budget ${TOTAL_BUDGET}`);
for (const file of kernelFiles) {
  const rel = relative(ROOT, file);
  const cap = PER_FILE_CAPS[rel] ?? DEFAULT_PER_FILE_CAP;
  const loc = locOf(file);
  if (loc > cap) failures.push(`${rel} LOC ${loc} > cap ${cap}`);
}
const termsTotal = tsFiles(termsDir)
  .filter((f) => !f.includes('/generated/'))
  .reduce((sum, f) => sum + locOf(f), 0);

if (failures.length > 0) {
  console.error('complexity:budget FAILED:');
  for (const f of failures) console.error(`  ${f}`);
  process.exit(1);
}
console.log(
  `complexity:budget ok — kernel ${total}/${TOTAL_BUDGET} LOC, terms ${termsTotal} LOC (tracked)`
);
