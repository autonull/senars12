import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Env confinement (TODO15 §1.5/S3.2, C63): `process.env` is read/written only
 * at the composition root's env module (plus the doctor validator that
 * audits env keys and the demo recorder that spawns a subprocess with an
 * inherited env). Everything else goes through `src/config/env.ts` —
 * config is profile/instance input, injected, never ambient.
 */
const ALLOWED: ReadonlySet<string> = new Set([
  'src/config/env.ts',
  'src/util/env-validate.ts',
  'src/bin/commands/demo/cli-record.ts',
]);

function tsFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...tsFiles(path));
    else if (entry.name.endsWith('.ts')) out.push(path);
  }
  return out;
}

describe('process.env confinement', () => {
  it('only allowlisted composition-root files touch process.env', () => {
    const offenders: string[] = [];
    for (const file of tsFiles(join(process.cwd(), 'src'))) {
      const rel = relative(process.cwd(), file).split('\\').join('/');
      if (ALLOWED.has(rel)) continue;
      if (/process\.env/.test(readFileSync(file, 'utf8'))) offenders.push(rel);
    }
    expect(offenders).toEqual([]);
  });

  it('the env module is the single write home', () => {
    const envModule = readFileSync(join(process.cwd(), 'src/config/env.ts'), 'utf8');
    expect(envModule).toContain('export function setEnvValue');
  });
});
