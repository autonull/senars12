#!/usr/bin/env tsx
/**
 * Oversize source audit — walks nested package modules rather than shallow globs.
 * Usage: pnpm refs:oversize [--check] [--cap <lines>]
 */

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { ROOT } from './lib/core/root.ts';

const args = process.argv.slice(2);
const check = args.includes('--check');
const capIndex = args.indexOf('--cap');
const cap = capIndex >= 0 ? Number(args[capIndex + 1] ?? 500) : 500;

const collect = (dir: string): string[] =>
  readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) return collect(path);
    return entry.endsWith('.ts') ? [path] : [];
  });

const packagesDir = join(ROOT, 'packages');
const files = readdirSync(packagesDir)
  .map((pkg) => join(packagesDir, pkg, 'src'))
  .filter((dir) => {
    try {
      return statSync(dir).isDirectory();
    } catch {
      return false;
    }
  })
  .flatMap(collect)
  .filter((file) => !file.includes('/generated/') && !file.endsWith('.d.ts'))
  .map((file) => ({
    file: relative(ROOT, file),
    lines: readFileSync(file, 'utf8').trimEnd().split('\n').length,
  }))
  .filter(({ lines }) => lines > cap)
  .sort((a, b) => b.lines - a.lines || a.file.localeCompare(b.file));

for (const { file, lines } of files) {
  console.log(`${String(lines).padStart(5)}  ${file}`);
}
console.log(`\n${files.length} source file(s) over ${cap} lines.`);
if (check && files.length > 0) process.exit(1);
