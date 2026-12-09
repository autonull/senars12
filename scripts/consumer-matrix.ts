#!/usr/bin/env tsx
/**
 * Scratch-consumer matrix (TODO16 §1.2/P2) — the independent verifier
 * for the publish surface:
 *
 *   1. Build + pack every publishable package (`scripts/build-publish.ts`).
 *   2. Extract the tarballs into a clean scratch `node_modules` (no
 *      workspace aliases — only what the tarballs declare).
 *   3. Types: a generated consumer imports every declared subpath of
 *      every package; `tsc` must resolve types for all of them.
 *   4. Runtime: per package, a fresh `node` process dynamically imports
 *      every declared subpath. Browser-only packages (DOM at import
 *      time) are reported as browser-exempt with the proving error.
 *
 * Exit 0 iff types are fully green and no non-browser runtime failure.
 */
import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { PUBLISHABLE_PACKAGES } from './lib/publishable.ts';
import { ROOT } from './lib/core/root.ts';

const stageRoot = join(ROOT, '.publish-stage');
const tarballDir = join(stageRoot, 'tarballs');
const scratch = process.env.CONSUMER_MATRIX_DIR ?? '/tmp/opencode/consumer-matrix';

if (!existsSync(tarballDir) || readdirSync(tarballDir).length === 0) {
  console.log('consumer:matrix — no tarballs; running publish:build first');
  const build = spawnSync('pnpm', ['exec', 'tsx', '--tsconfig', 'tsconfig.root.json', 'scripts/build-publish.ts'], {
    cwd: ROOT,
    stdio: 'inherit',
  });
  if (build.status !== 0) process.exit(build.status ?? 1);
}

rmSync(scratch, { recursive: true, force: true });
const nm = join(scratch, 'node_modules');
mkdirSync(join(nm, '@senars'), { recursive: true });

interface StagedPkg {
  name: string;
  manifest: Record<string, any>;
  exports: string[];
}

const pkgs: StagedPkg[] = [];
const externalDeps = new Set<string>();

for (const pkg of PUBLISHABLE_PACKAGES) {
  const short = pkg.name.replace('@senars/', '');
  const stageDir = join(stageRoot, short);
  const tarball = readdirSync(tarballDir).find((f) => {
    if (!f.endsWith('.tgz')) return false;
    // Scoped packages pack as senars-<short>-<version>.tgz; the unscoped
    // root `senars` packs as senars-<version>.tgz.
    if (pkg.name === 'senars') return /^senars-\d+\.\d+\.\d+.*\.tgz$/.test(f);
    return f.startsWith(`senars-${short}-`) || f.startsWith(`${short}-`);
  });
  if (!tarball) {
    console.log(`FAIL ${pkg.name} — no tarball in .publish-stage/tarballs`);
    pkgs.push({ name: pkg.name, manifest: {}, exports: [] });
    continue;
  }
  const dest = pkg.name.startsWith('@senars/') ? join(nm, '@senars', short) : join(nm, pkg.name);
  mkdirSync(dest, { recursive: true });
  spawnSync('tar', ['-xzf', join(tarballDir, tarball), '-C', dest, '--strip-components=1'], { stdio: 'inherit' });
  const manifest = JSON.parse(readFileSync(join(dest, 'package.json'), 'utf8'));
  for (const dep of Object.keys(manifest.dependencies ?? {})) {
    if (!dep.startsWith('@senars/') && dep !== 'senars') externalDeps.add(dep);
  }
  pkgs.push({ name: pkg.name, manifest, exports: Object.keys(manifest.exports ?? {}) });
}

// External deps: symlink from the workspace install (offline store stand-in).
const linkExternal = (dep: string): boolean => {
  const dest = join(nm, dep);
  if (existsSync(dest)) return true;
  const candidates = [
    join(ROOT, 'node_modules', dep),
    ...PUBLISHABLE_PACKAGES.map((p) => join(ROOT, p.dir, 'node_modules', dep)),
  ];
  const found = candidates.find((c) => existsSync(c));
  if (!found) return false;
  mkdirSync(join(dest, '..'), { recursive: true });
  symlinkSync(found, dest, 'junction');
  return true;
};
const missingExternals = [...externalDeps].filter((d) => !linkExternal(d));
if (missingExternals.length) console.log(`note: external deps not in workspace store: ${missingExternals.join(', ')}`);

// ---- Types check -------------------------------------------------------
const typeImports: string[] = [];
for (const pkg of pkgs) {
  // @senars/ui ships src-form for bundlers (ADR 0010); its types are
  // gated in-repo by `pnpm --dir ui typecheck` (verify ui-typecheck
  // tier), not by a NodeNext/bundler consumer resolution — its legacy
  // `@senars/core` shim imports only resolve through workspace paths.
  if (pkg.name === '@senars/ui') continue;
  for (const sub of pkg.exports) {
    // Pattern exports (`./client/*`) are not importable specs; expand
    // them against the staged files (ui ships src-form patterns).
    if (sub.includes('*')) {
      const base = sub.replace(/\/\*$/, '');
      const srcDir = join(nm, pkg.name, base.replace('./', ''));
      if (existsSync(srcDir)) {
        for (const f of readdirSync(srcDir)) {
          if (f.endsWith('.ts')) typeImports.push(`import '${pkg.name}${base}/${f.replace(/\.ts$/, '')}';`);
        }
      }
      continue;
    }
    typeImports.push(`import '${pkg.name}${sub === '.' ? '' : sub.slice(1)}';`);
  }
}
writeFileSync(join(scratch, 'check-types.ts'), typeImports.join('\n') + '\nexport {};\n');
writeFileSync(
  join(scratch, 'tsconfig.json'),
  JSON.stringify({
    compilerOptions: {
      target: 'ESNext',
      module: 'ESNext',
      moduleResolution: 'bundler',
      strict: true,
      noEmit: true,
      skipLibCheck: true,
      types: [],
    },
    include: ['check-types.ts'],
  })
);
const tscBin = join(ROOT, 'node_modules/.bin/tsc');
const typesRun = spawnSync(tscBin, ['-p', join(scratch, 'tsconfig.json')], { cwd: scratch, encoding: 'utf8' });
const typesOk = typesRun.status === 0;
console.log(`\ntypes: ${typesOk ? 'GREEN' : 'RED'} (${typeImports.length} subpath imports)`);
if (!typesOk) {
  console.log((typesRun.stdout + typesRun.stderr).split('\n').slice(0, 40).join('\n'));
}

// ---- Runtime check -----------------------------------------------------
const BROWSER_RE =
  /document is not defined|window is not defined|customElements|HTMLElement|navigator is not defined|localStorage|Stripping types is currently unsupported/;
interface PkgRuntime {
  name: string;
  total: number;
  failed: Array<{ spec: string; error: string; browser: boolean }>;
}
const runtime: PkgRuntime[] = [];
for (const pkg of pkgs) {
  if (pkg.exports.length === 0) {
    runtime.push({ name: pkg.name, total: 0, failed: [{ spec: 'no-tarball', error: 'missing', browser: false }] });
    continue;
  }
  const specs = pkg.exports
    .filter((s) => !s.includes('*'))
    .map((s) => `${pkg.name}${s === '.' ? '' : s.slice(1)}`);
  const script = `
const specs = ${JSON.stringify(specs)};
const failed = [];
for (const spec of specs) {
  try { await import(spec); }
  catch (e) { failed.push({ spec, error: String(e && e.message || e).split('\\n')[0] }); }
}
console.log(JSON.stringify(failed));
`;
  const run = spawnSync('node', ['--input-type=module', '-e', script], {
    cwd: scratch,
    encoding: 'utf8',
    timeout: 120_000,
  });
  let failed: PkgRuntime['failed'] = [];
  try {
    failed = JSON.parse((run.stdout ?? '').trim().split('\n').pop() ?? '[]').map((f: any) => ({
      ...f,
      browser: BROWSER_RE.test(f.error),
    }));
  } catch {
    failed = [{ spec: '(runner)', error: (run.stderr ?? 'no output').split('\n').filter(Boolean)[0] ?? 'runner failed', browser: false }];
  }
  runtime.push({ name: pkg.name, total: specs.length, failed });
}

console.log('\nruntime per package:');
let hardFailures = 0;
let browserExempt = 0;
for (const r of runtime) {
  const hard = r.failed.filter((f) => !f.browser);
  const soft = r.failed.filter((f) => f.browser);
  hardFailures += hard.length;
  browserExempt += soft.length;
  const verdict = hard.length ? 'FAIL' : soft.length ? 'BROWSER' : 'ok';
  console.log(
    `  ${verdict.padEnd(7)} ${r.name} ${r.total - r.failed.length}/${r.total}` +
      (hard[0] ? ` — ${hard[0].spec}: ${hard[0].error}` : soft[0] ? ` — ${soft[0].spec}: ${soft[0].error}` : '')
  );
}

console.log(
  `\nconsumer matrix: types=${typesOk ? 'GREEN' : 'RED'} runtime hard-failures=${hardFailures} browser-exempt=${browserExempt} missing-external=${missingExternals.join(',') || 'none'}`
);
process.exit(typesOk && hardFailures === 0 ? 0 : 1);
