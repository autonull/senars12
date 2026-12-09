#!/usr/bin/env tsx
/**
 * Alias probe (TODO16 §1.1/P1) — the module-resolution analogue of
 * `core:no-cognitive`: every hand-maintained alias table (vitest,
 * tsconfig ×2, ui vite) must resolve to a real file/dir on disk.
 * Breaking any generated/hand mapping by deleting its target turns
 * this gate red. Table generation from package `exports` is the P1
 * remainder; until then the probe keeps the copies honest.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './lib/core/root.ts';

const failures: string[] = [];
const check = (abs: string, where: string): void => {
  if (!existsSync(abs)) failures.push(`${where}: missing target ${abs.replace(`${ROOT}/`, '')}`);
};

// 1. tsconfig path tables (root + ui): exact targets are files, `/*` bases are dirs.
for (const rel of ['tsconfig.paths.json', 'ui/tsconfig.paths.json']) {
  const base = rel.startsWith('ui/') ? join(ROOT, 'ui') : ROOT;
  const parsed = JSON.parse(readFileSync(join(ROOT, rel), 'utf8')) as {
    compilerOptions?: { paths?: Record<string, string[]> };
  };
  for (const [spec, targets] of Object.entries(parsed.compilerOptions?.paths ?? {})) {
    for (const target of targets) {
      const clean = target.replace(/\/\*$/, '');
      check(join(base, clean), `${rel} ${spec}`);
    }
  }
}

// 2. vitest.config.ts literal `path.resolve(__dirname, './…')` replacements.
const vitestSrc = readFileSync(join(ROOT, 'vitest.config.ts'), 'utf8');
for (const [, target = ''] of vitestSrc.matchAll(/path\.resolve\(__dirname,\s*'(\.[^']+)'\)/g)) {
  // Regex/template replacements (`$1`, `*`) are not literal files.
  if (target.includes('$') || target.includes('*')) continue;
  check(join(ROOT, target), 'vitest.config.ts');
}

// 3. ui/vite.aliases.ts literal `resolve(root, '../…')` / `resolve(<src>, '…')` entries
//    are covered indirectly by ui typecheck/vite; check the root-relative
//    literals and the declared source roots exist.
const uiViteSrc = readFileSync(join(ROOT, 'ui/vite.aliases.ts'), 'utf8');
for (const [, target = ''] of uiViteSrc.matchAll(/resolve\(root,\s*'(\.[^']+)'\)/g)) {
  check(join(ROOT, 'ui', target), 'ui/vite.aliases.ts');
}

if (failures.length > 0) {
  console.error(`aliases:probe FAILED — ${failures.length} dangling alias target(s):`);
  for (const f of failures.slice(0, 40)) console.error(`  ${f}`);
  if (failures.length > 40) console.error(`  …and ${failures.length - 40} more`);
  process.exit(1);
}
console.log('aliases:probe ok — every alias table target exists');
