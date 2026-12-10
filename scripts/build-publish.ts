#!/usr/bin/env tsx
/**
 * Publish build (TODO16 §1.2/P2, ADR 0010 as amended) — per-module `tsc`
 * emit for every package in the publishable closure, specifier rewriting
 * to Node-ESM form, and staging of packed tarballs under
 * `.publish-stage/` with generated dist `exports`.
 *
 * Workspace-internal resolution stays source-form; this script is the
 * one place publish form is generated. `@senars/ui` stages client `src`
 * plus its tsup-built server entry. The scratch-consumer matrix
 * (`pnpm consumer:matrix`) is the verifier for the staged tarballs.
 *
 * Usage: pnpm publish:build [--package <name>]  (one package, for iteration)
 * Single-instance (TODO16 A5): `.publish-stage/publish-build.lock` refuses
 * a concurrent run fast, naming the live pid; a killed run's stale lock
 * and per-package scratch are taken over/cleaned by the next run.
 */
import { spawnSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import { PUBLISHABLE_PACKAGES } from './lib/publishable.ts';
import { tsconfigPaths } from './lib/aliases.ts';
import { ROOT } from './lib/core/root.ts';
import {
  PUBLISH_AUTHOR,
  PUBLISH_KEYWORDS,
  PUBLISH_LICENSE,
  PUBLISH_REPOSITORY_URL,
  publishDescription,
  publishReadme,
} from './lib/publish-metadata.ts';

const posix = (p: string): string => p.split(sep).join('/');
const only = process.argv.includes('--package')
  ? process.argv[process.argv.indexOf('--package') + 1]
  : undefined;

/** pnpm catalog versions, for rewriting `catalog:` deps in staged manifests. */
const catalogVersions = (): Record<string, string> => {
  const text = readFileSync(join(ROOT, 'pnpm-workspace.yaml'), 'utf8');
  const start = text.indexOf('\ncatalog:\n');
  if (start === -1) return {};
  const section = text.slice(start).split(/\n[a-zA-Z]/)[0] ?? '';
  const out: Record<string, string> = {};
  for (const m of section.matchAll(/^\s+"?([^"\s:]+)"?:\s*"([^"]+)"/gm)) out[m[1]!] = m[2]!;
  return out;
};
const CATALOG = catalogVersions();

const stagedDep = (range: string): string => {
  if (range.startsWith('catalog:')) return CATALOG[range.slice('catalog:'.length)] ?? '*';
  return range.startsWith('workspace:') ? range.slice('workspace:'.length) || '*' : range;
};

const walk = (dir: string, suffixes: string[]): string[] =>
  existsSync(dir)
    ? readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
        if (e.name === 'node_modules' || e.name === 'dist') return [];
        const full = join(dir, e.name);
        return e.isDirectory() ? walk(full, suffixes) : suffixes.some((s) => e.name.endsWith(s)) ? [full] : [];
      })
    : [];

/** Rewrite relative specifiers in emitted JS/d.ts to Node-ESM form. */
const rewriteSpecifiers = (pkgDist: string): number => {
  const specRe = /((?:from\s+|import\s*\(|import\s+|export\s+[^'"]*?from\s+))(['"])(\.[^'"]+)(\2)/g;
  let rewrites = 0;
  for (const file of [...walk(pkgDist, ['.js']), ...walk(pkgDist, ['.d.ts'])]) {
    const src = readFileSync(file, 'utf8');
    const dir = dirname(file);
    const out = src.replace(specRe, (whole, pre: string, q: string, spec: string) => {
      if (spec.endsWith('.json')) return whole;
      const clean = spec.replace(/\.tsx?$/, '');
      const abs = resolve(dir, clean);
      let next: string | undefined;
      if (clean.endsWith('/index') && existsSync(`${abs}.js`)) {
        next = `${clean}.js`;
      } else if (existsSync(`${abs}.js`)) {
        next = `${clean}.js`;
      } else if (existsSync(join(abs, 'index.js'))) {
        next = `${clean.replace(/\/$/, '')}/index.js`;
      }
      if (!next) return whole;
      rewrites++;
      return `${pre}${q}${next}${q}`;
    });
    // Published bin entries run under plain Node: tsx shebangs become node.
    const fixed = out.startsWith('#!/usr/bin/env tsx\n')
      ? `#!/usr/bin/env node\n${out.slice('#!/usr/bin/env tsx\n'.length)}`
      : out;
    if (fixed !== src) writeFileSync(file, fixed);
  }
  return rewrites;
};

interface PkgResult {
  name: string;
  ok: boolean;
  detail: string;
}

const results: PkgResult[] = [];
const stageRoot = join(ROOT, '.publish-stage');
const tarballDir = join(stageRoot, 'tarballs');
mkdirSync(tarballDir, { recursive: true });

// Single-instance lock (TODO16 A5): a timed-out build's orphan once raced
// a second run on `.publish-stage`. A live holder refuses fast naming its
// pid; a dead holder's lock is stale (kill -9 leaves it) and is taken over.
const lockPath = join(stageRoot, 'publish-build.lock');
const readLock = (): { pid: number; startedAt: string } | undefined => {
  try {
    const parsed = JSON.parse(readFileSync(lockPath, 'utf8')) as { pid?: unknown; startedAt?: unknown };
    return typeof parsed.pid === 'number'
      ? { pid: parsed.pid, startedAt: String(parsed.startedAt ?? '?') }
      : undefined;
  } catch {
    return undefined;
  }
};
const lockHolderAlive = (pid: number): boolean => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'EPERM';
  }
};
const existingLock = readLock();
if (existingLock && existingLock.pid !== process.pid && lockHolderAlive(existingLock.pid)) {
  console.error(
    `publish:build refused — another build is running (pid ${existingLock.pid}, started ${existingLock.startedAt}); wait for it or stop it`
  );
  process.exit(1);
}
if (existingLock) console.log(`publish:build — taking over stale lock from pid ${existingLock.pid}`);
writeFileSync(lockPath, JSON.stringify({ pid: process.pid, startedAt: new Date().toISOString() }));
const releaseLock = (): void => {
  if (readLock()?.pid === process.pid) rmSync(lockPath, { force: true });
};
process.on('exit', releaseLock);

for (const pkg of PUBLISHABLE_PACKAGES) {
  if (only && pkg.name !== only) continue;
  const pkgDir = join(ROOT, pkg.dir);
  const manifest = JSON.parse(readFileSync(join(pkgDir, 'package.json'), 'utf8')) as Record<string, unknown>;
  const stageDir = join(stageRoot, pkg.name.replace('@senars/', ''));
  rmSync(stageDir, { recursive: true, force: true });
  mkdirSync(stageDir, { recursive: true });

  const deps = {
    ...((manifest.dependencies as Record<string, string>) ?? {}),
    ...((manifest.peerDependencies as Record<string, string>) ?? {}),
  };
  // Metadata from the single publish declaration (TODO16 A6/U8): staged
  // tarballs carry description/license/repository/author/keywords even
  // though workspace manifests stay bare.
  const description = publishDescription(
    pkg.name,
    pkg.dir,
    ROOT,
    typeof manifest.description === 'string' ? manifest.description : undefined
  );
  const stagedManifest: Record<string, unknown> = {
    name: manifest.name,
    version: manifest.version ?? '0.1.0',
    description,
    license: typeof manifest.license === 'string' ? manifest.license : PUBLISH_LICENSE,
    author: manifest.author ?? PUBLISH_AUTHOR,
    repository: { type: 'git', url: PUBLISH_REPOSITORY_URL, directory: pkg.dir },
    homepage: PUBLISH_REPOSITORY_URL.replace(/\.git$/, ''),
    bugs: { url: `${PUBLISH_REPOSITORY_URL.replace(/\.git$/, '')}/issues` },
    keywords: [...PUBLISH_KEYWORDS],
    type: 'module',
    files: ['dist'],
    dependencies: Object.fromEntries(Object.entries(deps).map(([k, v]) => [k, stagedDep(v)])),
  };

  if (pkg.name === '@senars/ui') {
    // ADR 0010: client ships src; server entry is the tsup build.
    cpSync(join(pkgDir, 'src'), join(stageDir, 'src'), { recursive: true });
    const serverEntry = ['dist/server/index.mjs', 'dist/server/index.js'].find((p) =>
      existsSync(join(pkgDir, p))
    );
    const serverBuilt = serverEntry !== undefined;
    if (serverBuilt) {
      mkdirSync(join(stageDir, 'dist'), { recursive: true });
      cpSync(join(pkgDir, 'dist/server'), join(stageDir, 'dist/server'), { recursive: true });
      // tsup-bundled terms parser requires `../peggy-generated.cjs`
      // relative to the bundle chunks — ship it beside dist/server.
      const peggy = join(ROOT, 'packages/terms/src/peggy-generated.cjs');
      if (existsSync(peggy)) cpSync(peggy, join(stageDir, 'dist/peggy-generated.cjs'));
    }
    stagedManifest.files = serverBuilt ? ['src', 'dist'] : ['src'];
    stagedManifest.exports = {
      '.': { types: './src/index.ts', import: './src/index.ts' },
      './client/*': { types: './src/client/*.ts', import: './src/client/*.ts' },
      './framework': { types: './src/client/framework/index.ts', import: './src/client/framework/index.ts' },
      './scenarios': { types: './src/server/scenarios.ts', import: './src/server/scenarios.ts' },
      ...(serverBuilt
        ? { './server': { types: './src/server/index.ts', import: `./${serverEntry}` } }
        : { './server': { types: './src/server/index.ts', import: './src/server/index.ts' } }),
      './server/*': { types: './src/server/*.ts', import: './src/server/*.ts' },
    };
    results.push({ name: pkg.name, ok: true, detail: `src staged${serverBuilt ? ' + tsup server' : ' (server not built)'}` });
  } else {
    const srcDir = join(pkgDir, 'src');
    // Root package: emit into dist-publish/ so the repo-root dist/ (pre-existing pack output) is never destroyed.
    const distDir = pkg.dir === '.' ? join(pkgDir, 'dist-publish') : join(pkgDir, 'dist');
    if (!existsSync(srcDir)) {
      results.push({ name: pkg.name, ok: false, detail: 'no src/ directory' });
      continue;
    }
    const publishTsconfig = join(pkgDir, 'tsconfig.publish.json');
    // Workspace paths from the alias declaration: per-package tsconfigs
    // carry none, and dir-index subpaths (`@senars/util/collections`)
    // do not resolve through package `exports` alone. `rootDir` is the
    // repo root so cross-package sources in the program do not trip
    // TS6059; only this package's `src/` tree is kept from the emit
    // (dependencies' emitted files are discarded — they ship in their
    // own tarballs). Errors in dependency files are judged by their own
    // package's emit, so only own-`src/` errors fail this package.
    const depth = pkg.dir.split('/').length;
    const relPrefix = pkg.dir === '.' ? './' : '../'.repeat(depth);
    const paths = Object.fromEntries(
      Object.entries(tsconfigPaths('./')).map(([k, v]) => [
        k,
        v.map((target) => relPrefix + target.slice(2)),
      ])
    );
    // Start clean even if a killed earlier run left scratch behind,
    // and always clean up on the way out (continue paths included).
    rmSync(publishTsconfig, { force: true });
    rmSync(join(pkgDir, 'dist-emit'), { recursive: true, force: true });
    try {
    writeFileSync(
      publishTsconfig,
      JSON.stringify({
        extends: existsSync(join(pkgDir, 'tsconfig.json')) ? './tsconfig.json' : '../../tsconfig.base.json',
        compilerOptions: {
          noEmit: false,
          declaration: true,
          declarationMap: false,
          emitDeclarationOnly: false,
          allowImportingTsExtensions: false,
          // Plain-node-safe emit: the tsx runtime helper this option injects
          // strips .js at runtime and breaks dynamic imports under node.
          rewriteRelativeImportExtensions: false,
          rootDir: relPrefix,
          outDir: './dist-emit',
          tsBuildInfoFile: './dist-emit/tsconfig.publish.tsbuildinfo',
          paths,
        },
        include: ['src/**/*.ts', 'src/**/*.tsx'],
        exclude: ['node_modules', 'dist', 'dist-emit', '**/*.test.ts', '**/*.spec.ts', '**/*.stories.ts'],
      })
    );
    const tsc = spawnSync(join(ROOT, 'node_modules/.bin/tsc'), ['-p', 'tsconfig.publish.json'], {
      cwd: pkgDir,
      encoding: 'utf8',
    });
    const emitRoot = join(pkgDir, 'dist-emit', pkg.dir, 'src');
    const ownErrors = (tsc.stdout + tsc.stderr)
      .split('\n')
      .filter((l) => /^src[/\\]/.test(l) && /error TS/.test(l));
    // Pre-existing type debt in a package (e.g. @senars/ui-components:
    // 39 errors under its own tsconfig at TODO16 time) must not block
    // the publish emit — tsc emits JS+d.ts despite errors. Fail only
    // when the emitted tree is incomplete for the package's modules.
    const expectedModules = walk(srcDir, ['.ts', '.tsx']).filter(
      (f) => !/\.(test|spec|stories)\./.test(f) && !f.endsWith('.d.ts')
    );
    const complete =
      existsSync(emitRoot) &&
      expectedModules.every((f) => {
        const rel = relative(srcDir, f).replace(/\.tsx?$/, '.js');
        return existsSync(join(emitRoot, rel));
      });
    if (!complete) {
      const first = ownErrors.slice(0, 12).join(' | ') || (tsc.stdout + tsc.stderr).split('\n').filter(Boolean)[0] || 'no output';
      results.push({ name: pkg.name, ok: false, detail: `tsc emit failed: ${first}` });
      continue;
    }
    if (ownErrors.length > 0) {
      console.log(`warn ${pkg.name} — ${ownErrors.length} pre-existing type error(s) (emit complete): ${ownErrors[0]}`);
    }
    rmSync(distDir, { recursive: true, force: true });
    mkdirSync(distDir, { recursive: true });
    cpSync(emitRoot, distDir, { recursive: true });
    } finally {
      rmSync(publishTsconfig, { force: true });
      rmSync(join(pkgDir, 'dist-emit'), { recursive: true, force: true });
    }
    // Package-root data assets read relative to the package root at
    // runtime (e.g. @senars/observe's programs.json) ship at the staged
    // package root, mirroring the source layout.
    for (const asset of walk(pkgDir, ['.json'])) {
      const rel = relative(pkgDir, asset);
      if (rel === 'programs.json') cpSync(asset, join(stageDir, rel));
    }
    // JSON assets and CJS companions (e.g. peggy-generated.cjs) travel
    // with the modules that import them.
    for (const asset of walk(srcDir, ['.json', '.cjs'])) {
      const rel = relative(srcDir, asset);
      // A nested src/package.json (tsx dev scope, e.g. @senars/cli) must not
      // ship in dist/: it hijacks self-reference resolution to .ts sources.
      if (rel === 'package.json') continue;
      mkdirSync(join(distDir, dirname(rel)), { recursive: true });
      cpSync(asset, join(distDir, rel));
    }
    const rewrites = rewriteSpecifiers(distDir);

    // Exact exports for every emitted module (stem + dir + .js forms).
    const exportsMap: Record<string, unknown> = {};
    const jsFiles = walk(distDir, ['.js']).map((f) => posix(relative(distDir, f))).sort();
    const entry = (stem: string, relJs: string) => ({
      types: `./dist/${relJs.replace(/\.js$/, '.d.ts')}`,
      import: `./dist/${relJs}`,
    });
    for (const js of jsFiles) {
      const stem = js.replace(/\.js$/, '');
      exportsMap[`./${stem}`] = entry(stem, js);
      exportsMap[`./${stem}.js`] = entry(stem, js);
      if (stem.endsWith('/index')) {
        const dirStem = stem.slice(0, -'/index'.length);
        exportsMap[`./${dirStem}`] = entry(dirStem, js);
        exportsMap[`./${dirStem}.js`] = entry(dirStem, js);
      }
      if (stem === 'index') exportsMap['.'] = entry(stem, js);
    }
    stagedManifest.exports = exportsMap;
    stagedManifest.main = './dist/index.js';
    stagedManifest.types = './dist/index.d.ts';

    cpSync(distDir, join(stageDir, 'dist'), { recursive: true });
    results.push({ name: pkg.name, ok: true, detail: `${jsFiles.length} modules, ${rewrites} specifier rewrites` });
  }

  if (pkg.name === '@senars/bin') stagedManifest.bin = { senars: './dist/senars.js' };
  if (pkg.name === 'senars') stagedManifest.bin = { senars: './dist/bin/senars.js' };

  if (existsSync(join(pkgDir, 'README.md'))) {
    cpSync(join(pkgDir, 'README.md'), join(stageDir, 'README.md'));
  } else {
    writeFileSync(
      join(stageDir, 'README.md'),
      publishReadme({
        name: pkg.name,
        dir: pkg.dir,
        description,
        exports: Object.keys((stagedManifest.exports as Record<string, unknown>) ?? {}),
      })
    );
  }
  if (existsSync(join(ROOT, 'LICENSE'))) cpSync(join(ROOT, 'LICENSE'), join(stageDir, 'LICENSE'));
  stagedManifest.files = [
    ...(stagedManifest.files as string[]),
    'README.md',
    'LICENSE',
    ...(existsSync(join(stageDir, 'programs.json')) ? ['programs.json'] : []),
  ];
  writeFileSync(join(stageDir, 'package.json'), JSON.stringify(stagedManifest, null, 2) + '\n');

  const pack = spawnSync('npm', ['pack', '--silent', '--pack-destination', tarballDir], {
    cwd: stageDir,
    encoding: 'utf8',
  });
  const tarball = (pack.stdout ?? '').trim().split('\n').filter(Boolean).pop();
  if (pack.status !== 0 || !tarball) {
    results[results.length - 1] = {
      name: pkg.name,
      ok: false,
      detail: `npm pack failed: ${(pack.stderr ?? '').split('\n').filter(Boolean)[0] ?? 'unknown'}`,
    };
  }
}

for (const r of results) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name} — ${r.detail}`);
const failed = results.filter((r) => !r.ok);
console.log(`publish:build ${results.length - failed.length}/${results.length} packages staged`);
process.exit(failed.length === 0 ? 0 : 1);
