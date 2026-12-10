/**
 * Permanent zero-reference census (TODO17 §1.4, absorbing the s13/s15 ad-hoc
 * censuses and the P0 scoped sweep). A shipped module no file imports — and
 * no entrypoint, manifest, HTML, or storybook root reaches — is dead surface
 * that cannot silently regrow: either delete it or allowlist it here with a
 * reason and an owner phase.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import { FLAKE_REGISTRY } from './flake-registry.ts';

const rel = (root: string, file: string): string => relative(root, file).split(sep).join('/');
const isCode = (n: string): boolean =>
  (n.endsWith('.ts') || n.endsWith('.tsx') || n.endsWith('.js') || n.endsWith('.mjs')) &&
  !n.endsWith('.d.ts');

function walk(dir: string, out: string[] = []): string[] {
  if (!existsSync(dir)) return out;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === 'dist' || e.name === '.turbo') continue;
    const full = join(dir, e.name);
    if (e.isDirectory()) walk(full, out);
    else if (isCode(e.name)) out.push(full);
  }
  return out;
}

const ENTRY = /(^|\/)(index|main|senars|cli|entry|entry-standalone)\.(ts|tsx)$/;
const STORY = /\.stories\./;
const SPEC = /(?:from|import|require\(|export\s+from|import\()\s*['"]([^'"]+)['"]|modulePath:\s*['"]([^'"]+)['"]/g;

/**
 * Zero-ref survivors that stay by decision, not by oversight. Each entry
 * names why the module is unreachable-by-import yet retained, and the owner
 * phase that dispositions it. `refs:scan` fails when an entry goes stale
 * (starts being imported, or vanishes) so the list cannot rot.
 */
export const ZERO_REF_ALLOWLIST: Record<string, string> = {
  'packages/bag/src/fenwick.ts': 'publishable subpath, no importer since extraction — P6 bulk disposition',
  'packages/governance/src/proposal-router.ts': 'publishable subpath beside proposal-router-port — P6 bulk disposition',
  'packages/kernel/src/reduce.ts': 'publishable subpath (619L), kernelOutwardImports still cite it — P6 bulk disposition',
  'packages/log/src/compact.ts': 'publishable subpath, no importer — P6 bulk disposition',
  'packages/log/src/mine.ts': 'publishable subpath, no importer (also inventory zeroReferenceModules) — P6 bulk disposition',
  'packages/logics/src/nal/laws.ts': 'publishable subpath, laws superseded by verification laws — P6 bulk disposition',
  'packages/logics/src/nal/temporal.ts': 'publishable subpath, no importer — P6 bulk disposition',
  'packages/mining/src/learn.ts': 'publishable subpath, no importer — P6 bulk disposition',
  'packages/oracles/src/OracleSpec.ts': 'publishable subpath (686L), oracle ops live in oracle.ts — P6 bulk disposition',
  'packages/schemas/src/budget-types.ts': 'publishable subpath (12L), no importer — P6 bulk disposition',
  'packages/schemas/src/nar-events.ts': 'publishable subpath, no importer — P6 bulk disposition',
  'packages/schemas/src/proposal-events.ts': 'publishable subpath, no importer — P6 bulk disposition',
  'packages/surface/src/mcp/generated-server.ts': 'publishable subpath (667L), honest-refusal surface with no consumer — P6 bulk disposition',
  'packages/types/src/capability.ts': 'publishable subpath (17L), no importer — P6 bulk disposition',
  'ui/src/client/apps/ask/main-v2.ts': 'ui app entry candidate beside main — P6 bulk disposition',
  'ui/src/client/components/composer-focus.ts': 'ui client module, no importer — P6 bulk disposition',
  'ui/src/client/components/lazy-graph-viewport.ts': 'ui client module, no importer — P6 bulk disposition',
  'ui/src/client/components/workspace-hud.ts': 'ui client module, no importer — P6 bulk disposition',
  'ui/src/client/core/design-catalog.ts': 'ui client module, no importer — P6 bulk disposition',
  'ui/src/client/core/shape-registry.ts': 'ui client module, no importer — P6 bulk disposition',
  'ui/src/client/framework/arrangement-registry.ts': 'ui client module, no importer — P6 bulk disposition',
  'ui/src/client/framework/focus-kind-registry.ts': 'ui client module, no importer — P6 bulk disposition',
  'ui/src/client/shims/node-builtins.ts': 'ui shim consumed by bundler config, not imports — P6 bulk disposition',
  'ui/src/client/utils/token-utils.ts': 'ui client module, no importer — P6 bulk disposition',
};

export interface RefsScanResult {
  readonly zeroRef: string[];
  readonly violations: string[];
  readonly counts: { shipped: number; importers: number; allowlisted: number; scripts: number; skipSites: number };
}

export function scanRefs(root: string): RefsScanResult {
  const packagesDir = join(root, 'packages');
  const scopeDirs = existsSync(packagesDir)
    ? readdirSync(packagesDir, { withFileTypes: true })
        .filter((e) => e.isDirectory())
        .map((e) => join(packagesDir, e.name, 'src'))
        .filter((d) => existsSync(d))
    : [];
  const shipped = [...scopeDirs, join(root, 'observe/src'), join(root, 'ui/src')].flatMap((d) =>
    walk(d)
  );
  const targets = new Set(shipped.filter((f) => !f.includes('.test.') && !STORY.test(f)));
  const targetSet = new Set(targets);

  const pkgOf = new Map<string, string>();
  for (const e of readdirSync(packagesDir, { withFileTypes: true })) {
    if (!e.isDirectory()) continue;
    const pj = join(packagesDir, e.name, 'package.json');
    if (existsSync(pj)) {
      try {
        pkgOf.set((JSON.parse(readFileSync(pj, 'utf8')) as { name: string }).name, e.name);
      } catch {
        /* malformed package.json surfaces in its own gate */
      }
    }
  }
  pkgOf.set('@senars/observe', 'observe');

  const resolveSpec = (spec: string, fromFile: string): string[] => {
    const bases: string[] = [];
    if (spec.startsWith('/')) bases.push(spec);
    else if (spec.startsWith('.')) bases.push(resolve(dirname(fromFile), spec));
    else if (spec.startsWith('@senars/')) {
      const [scope, name, ...rest] = spec.split('/');
      const pkgName = `${scope}/${name}`;
      const dir = pkgOf.get(pkgName);
      if (dir) {
        const base =
          dir === 'observe' ? join(root, 'observe/src') : join(packagesDir, dir, 'src');
        bases.push(rest.length ? join(base, ...rest) : base);
      }
    }
    const hits: string[] = [];
    for (const b of bases) {
      for (const cand of [b, `${b}.ts`, `${b}.tsx`, join(b, 'index.ts'), join(b, 'index.tsx')]) {
        if (targetSet.has(cand)) hits.push(cand);
      }
      if (b.endsWith('.js') && targetSet.has(`${b.slice(0, -3)}.ts`)) hits.push(`${b.slice(0, -3)}.ts`);
    }
    return hits;
  };

  const importerFiles = [
    ...walk(packagesDir),
    ...walk(join(root, 'observe')),
    ...walk(join(root, 'ui/src')),
    ...walk(join(root, 'scripts')),
    ...walk(join(root, 'tests')),
    ...readdirSync(root).filter(isCode).map((f) => join(root, f)),
  ];
  const imported = new Set<string>();
  for (const file of importerFiles) {
    let text: string;
    try {
      text = readFileSync(file, 'utf8');
    } catch {
      continue;
    }
    for (const m of text.matchAll(SPEC)) {
      const spec = m[1] ?? m[2];
      if (!spec) continue;
      // manifest modulePath values are relative to the commands/ parent dir
      const specs =
        m[2] && basename(file) === 'manifest.ts'
          ? [resolve(dirname(file), '..', spec)]
          : [spec];
      for (const s of specs) {
        for (const hit of resolveSpec(s, file)) if (hit !== file) imported.add(hit);
      }
    }
  }

  const zeroRef = [...targets]
    .filter((f) => !ENTRY.test(rel(root, f)) && !imported.has(f))
    .map((f) => rel(root, f))
    .sort();

  const violations: string[] = [];
  for (const z of zeroRef) {
    if (!(z in ZERO_REF_ALLOWLIST)) violations.push(`zero-ref module, no importer: ${z}`);
  }
  for (const [file, reason] of Object.entries(ZERO_REF_ALLOWLIST)) {
    if (!zeroRef.includes(file)) {
      violations.push(`stale allowlist entry (${reason}): ${file} is imported, an entrypoint, or gone`);
    }
  }

  // Script reachability: every top-level script must be cited by a root
  // package.json script value (s15 census as a permanent gate).
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as {
    scripts: Record<string, string>;
  };
  const scriptValues = Object.values(pkg.scripts).join('\n');
  const topScripts = readdirSync(join(root, 'scripts')).filter((f) => f.endsWith('.ts'));
  const scriptTexts = new Map(
    topScripts.map((s) => [s, readFileSync(join(root, 'scripts', s), 'utf8')])
  );
  for (const s of topScripts) {
    if (scriptValues.includes(s)) continue;
    const stem = s.replace(/\.ts$/, '');
    const importedByOther = [...scriptTexts.entries()].some(
      ([other, text]) => other !== s && text.includes(stem)
    );
    if (!importedByOther) violations.push(`script not cited by any root script: scripts/${s}`);
  }

  // Flake registry: every named test still exists with its name present.
  for (const entry of FLAKE_REGISTRY) {
    const abs = join(root, entry.file);
    if (!existsSync(abs) || !readFileSync(abs, 'utf8').includes(entry.name)) {
      violations.push(`flake registry stale: ${entry.file} (${entry.name})`);
    }
  }

  // Skip audit: every skipIf/skip site lives in a file that gates on env or
  // model presence (process.env / existsSync) — no silent unconditional skips.
  let skipSites = 0;
  for (const file of walk(join(root, 'tests'))) {
    if (!file.includes('.test.')) continue;
    const text = readFileSync(file, 'utf8');
    const sites = [...text.matchAll(/\.(skipIf|skip)\b/g)].length;
    skipSites += sites;
    if (sites > 0 && !text.includes('process.env') && !text.includes('existsSync')) {
      violations.push(`skip site without env/model gate: ${rel(root, file)}`);
    }
  }

  return {
    zeroRef,
    violations,
    counts: {
      shipped: targets.size,
      importers: importerFiles.length,
      allowlisted: zeroRef.filter((z) => z in ZERO_REF_ALLOWLIST).length,
      scripts: topScripts.length,
      skipSites,
    },
  };
}
