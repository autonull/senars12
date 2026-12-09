#!/usr/bin/env tsx
/**
 * Examples check (TODO16 §P1/B5 disposition) — every `examples/*.ts` is a
 * golden fixture: it must execute green under the mock LM. An example
 * that cannot run is deleted-with-mapping, never left orphaned.
 */
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './lib/core/root.ts';

const examples = readdirSync(join(ROOT, 'examples'))
  .filter((f) => f.endsWith('.ts'))
  .sort();

const failures: string[] = [];
for (const file of examples) {
  const { status, error } = spawnSync(
    'pnpm',
    ['exec', 'tsx', '--tsconfig', 'tsconfig.root.json', join('examples', file)],
    {
      cwd: ROOT,
      stdio: 'inherit',
      env: { ...process.env, LM_PROVIDER: 'mock' },
      timeout: 120_000,
    }
  );
  const ok = !error && status === 0;
  console.log(`examples:check ${file} ${ok ? 'ok' : 'FAILED'}`);
  if (!ok) failures.push(file);
}

if (failures.length > 0) {
  console.error(`examples:check FAILED — ${failures.join(', ')}`);
  process.exit(1);
}
console.log(`examples:check ok — ${examples.length} example(s) green`);
