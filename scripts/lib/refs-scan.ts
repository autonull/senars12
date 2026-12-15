/**
 * Permanent zero-reference census (TODO17 §1.4, absorbing the s13/s15 ad-hoc
 * censuses and the P0 scoped sweep). A shipped module no file imports — and
 * no entrypoint, manifest, HTML, or storybook root reaches — is dead surface
 * that cannot silently regrow: either delete it or allowlist it here with a
 * reason and an owner phase.
 */
import { existsSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import { basename, dirname, join, normalize, relative, resolve, sep } from 'node:path';
import { VITEST_TIERS } from './core/gates.ts';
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

function walkHtml(dir: string, out: string[] = []): string[] {
  if (!existsSync(dir)) return out;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === 'dist') continue;
    const full = join(dir, e.name);
    if (e.isDirectory()) walkHtml(full, out);
    else if (e.name.endsWith('.html')) out.push(full);
  }
  return out;
}

const ENTRY = /(^|\/)(index|main|senars|cli|entry|entry-standalone)\.(ts|tsx)$/;
const STORY = /\.stories\./;
/** A process spawn whose argv[0] is a registry fetcher (Batch 48 census). */
const SPAWN_REGISTRY =
  /(?:execFileSync|execFileAsync|execFile|execSync|spawnSync|spawn)\(\s*['"](?:npx|pnpx)['"]/;
const SPEC =
  /(?:from|import|require\(|export\s+from|import\()\s*['"]([^'"]+)['"]|modulePath:\s*['"]([^'"]+)['"]/g;

/**
 * Zero-ref survivors that stay by decision, not by oversight. Each entry
 * names why the module is unreachable-by-import yet retained, and the owner
 * phase that dispositions it. `refs:scan` fails when an entry goes stale
 * (starts being imported, or vanishes) so the list cannot rot. Empty since
 * TODO17 P6: all 24 s1 survivors were wired to consumers/tests or reached
 * by HTML/config roots the scanner now covers.
 */
export const ZERO_REF_ALLOWLIST: Record<string, string> = {
  // Empty (TODO17 P6): every former survivor is wired — imported by a
  // consumer or a behavioral test, reached by an HTML entry, or named by
  // bundler config (refs-scan importer roots cover ui/**). New zero-ref
  // modules fail the gate; keep this list empty by wiring or deleting.
};

export interface RefsScanResult {
  readonly zeroRef: string[];
  readonly violations: string[];
  readonly counts: {
    shipped: number;
    importers: number;
    allowlisted: number;
    scripts: number;
    skipSites: number;
  };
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
  const bareCheckScripts: string[] = [];
  for (const e of readdirSync(packagesDir, { withFileTypes: true })) {
    if (!e.isDirectory()) continue;
    const pj = join(packagesDir, e.name, 'package.json');
    if (existsSync(pj)) {
      try {
        const manifest = JSON.parse(readFileSync(pj, 'utf8')) as {
          name: string;
          scripts?: Record<string, string>;
        };
        pkgOf.set(manifest.name, e.name);
        // A bare per-package `tsc --noEmit` lane cannot typecheck a
        // source-aliased monorepo package in isolation (cross-package
        // imports resolve to sibling `src/` trees outside its rootDir);
        // the root typecheck program is the canonical lane (TODO22 §2.1).
        if (manifest.scripts?.check === 'tsc --noEmit') bareCheckScripts.push(e.name);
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
        const base = dir === 'observe' ? join(root, 'observe/src') : join(packagesDir, dir, 'src');
        bases.push(rest.length ? join(base, ...rest) : base);
      }
    }
    const hits: string[] = [];
    for (const b of bases) {
      for (const cand of [b, `${b}.ts`, `${b}.tsx`, join(b, 'index.ts'), join(b, 'index.tsx')]) {
        if (targetSet.has(cand)) hits.push(cand);
      }
      if (b.endsWith('.js') && targetSet.has(`${b.slice(0, -3)}.ts`))
        hits.push(`${b.slice(0, -3)}.ts`);
    }
    return hits;
  };

  const importerFiles = [
    ...walk(packagesDir),
    ...walk(join(root, 'observe')),
    // Whole ui tree (src + scripts + tests + vite configs): token-utils is
    // imported by ui/scripts and ui/tests, the node-builtins shim is named
    // by ui/vite.config.ts — ui/src-only roots false-flagged both (TODO17 s2).
    ...walk(join(root, 'ui')),
    ...walk(join(root, 'scripts')),
    ...walk(join(root, 'tests')),
    ...readdirSync(root)
      .filter(isCode)
      .map((f) => join(root, f)),
  ];
  const imported = new Set<string>();
  const spawnRegistrySites: string[] = [];
  for (const file of importerFiles) {
    let text: string;
    try {
      text = readFileSync(file, 'utf8');
    } catch {
      continue;
    }
    // Local-binary invocation census (Batch 48): a spawn of `npx`/`pnpx`
    // reaches the registry at run time (see the census block below).
    if (SPAWN_REGISTRY.test(text)) spawnRegistrySites.push(rel(root, file));
    for (const m of text.matchAll(SPEC)) {
      const spec = m[1] ?? m[2];
      if (!spec) continue;
      // manifest modulePath values are relative to the commands/ parent dir
      const specs =
        m[2] && basename(file) === 'manifest.ts' ? [resolve(dirname(file), '..', spec)] : [spec];
      for (const s of specs) {
        for (const hit of resolveSpec(s, file)) if (hit !== file) imported.add(hit);
      }
    }
    // Manifest lazy-subcommand paths (plain quoted './commands/*.js' values,
    // no modulePath: prefix) root their modules the same way (TODO17 S3).
    if (basename(file) === 'manifest.ts') {
      for (const m of text.matchAll(/['"](\.\/commands\/[^'"]+\.js)['"]/g)) {
        const s = resolve(dirname(file), '..', m[1]!);
        for (const hit of resolveSpec(s, file)) if (hit !== file) imported.add(hit);
      }
    }
    // Config path refs: resolve(__dirname, '<path>') in vite configs names
    // shipped files by path string (node-builtins shim), not by import.
    for (const m of text.matchAll(/resolve\(__dirname,\s*['"]([^'"]+)['"]\)/g)) {
      const spec = m[1]!.startsWith('.') ? m[1]! : `./${m[1]!}`;
      for (const hit of resolveSpec(spec, file)) if (hit !== file) imported.add(hit);
    }
  }

  // HTML entry refs: <script src> / <link href> in ui html entries name
  // entry modules (ask/main-v2.ts) that no import statement reaches.
  const htmlFiles = walkHtml(join(root, 'ui/src'));
  for (const file of htmlFiles) {
    const text = readFileSync(file, 'utf8');
    for (const m of text.matchAll(/(?:src|href)="([^"]+)"/g)) {
      const spec = m[1]!;
      if (!spec.startsWith('.')) continue;
      for (const hit of resolveSpec(spec, file)) if (hit !== file) imported.add(hit);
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
      violations.push(
        `stale allowlist entry (${reason}): ${file} is imported, an entrypoint, or gone`
      );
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

  for (const dir of bareCheckScripts) {
    violations.push(
      `vestigial bare-tsc check script (root typecheck lane is canonical): packages/${dir}/package.json`
    );
  }

  // Script-entry census: every file a manifest script invokes must exist
  // (`.js` specifiers resolve to `.ts` sources; `dist/` is build output).
  // Ungated script lanes rot silently when layouts move (TODO22 Batch 32).
  const scriptManifests = [
    join(root, 'package.json'),
    ...readdirSync(packagesDir, { withFileTypes: true })
      .filter((e) => e.isDirectory())
      .map((e) => join(packagesDir, e.name, 'package.json')),
    join(root, 'observe/package.json'),
    join(root, 'ui-contract/package.json'),
    join(root, 'ui/package.json'),
  ].filter((f) => existsSync(f));
  const scriptFile = /(?<![\w@/-])((?:\.{1,2}\/)?[\w./-]+\.(?:tsx|ts|mjs|js|sh))(?![A-Za-z0-9])/g;
  const manifestData: {
    relPath: string;
    dirKey: string;
    name?: string;
    scripts: Record<string, string>;
    catalogRefs: { name: string; catalog: string }[];
    depNames: string[];
  }[] = [];
  for (const manifestPath of scriptManifests) {
    let manifest: {
      name?: string;
      scripts?: Record<string, string>;
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
      peerDependencies?: Record<string, string>;
      optionalDependencies?: Record<string, string>;
      pnpm?: { overrides?: Record<string, string> };
    };
    try {
      manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as typeof manifest;
    } catch {
      continue;
    }
    const depEntries = [
      manifest.dependencies,
      manifest.devDependencies,
      manifest.peerDependencies,
      manifest.optionalDependencies,
      manifest.pnpm?.overrides,
    ].flatMap((deps) => Object.entries(deps ?? {}));
    const catalogRefs = depEntries
      .filter(([, v]) => typeof v === 'string' && v.startsWith('catalog:'))
      .map(([name, v]) => ({ name, catalog: (v as string).slice('catalog:'.length) }));
    manifestData.push({
      relPath: rel(root, manifestPath),
      dirKey: rel(root, dirname(manifestPath)) || '.',
      name: manifest.name,
      scripts: manifest.scripts ?? {},
      catalogRefs,
      depNames: depEntries.map(([name]) => name),
    });
    const base = dirname(manifestPath);
    for (const [name, value] of Object.entries(manifest.scripts ?? {})) {
      for (const m of value.matchAll(scriptFile)) {
        const tok = m[1]!;
        if (tok.includes('*') || tok.split('/').includes('dist')) continue;
        const abs = resolve(base, tok);
        const candidates = [
          abs,
          abs.replace(/\.js$/, '.ts'),
          abs.replace(/\.js$/, '.tsx'),
          abs.replace(/\.mjs$/, '.ts'),
        ];
        if (!candidates.some((c) => existsSync(c))) {
          violations.push(
            `script "${name}" references missing file ${tok}: ${rel(root, manifestPath)}`
          );
        }
      }
    }
  }

  // Subsidiary-invocation census: a manifest script that invokes another
  // workspace package (`pnpm --dir/--filter … <script>`, or `pnpm run <script>`
  // in its own manifest) must name a script the target actually declares.
  // Recursive (`-r`) invocations silently skip packages missing the script,
  // so without `--if-present` every matched package must declare it; pnpm
  // builtins in script position (`pack`, `exec`, …) are exempt (TODO22 Batch 33).
  // `test`/`start`/`stop`/`restart` are aliases for same-named scripts, not
  // builtins — only genuinely script-less pnpm verbs are exempt.
  const pnpmBuiltins = new Set([
    'add',
    'dlx',
    'exec',
    'install',
    'pack',
    'publish',
    'remove',
    'update',
  ]);
  const scriptsByName = new Map<string, Record<string, string>>();
  const scriptsByDir = new Map<string, Record<string, string>>();
  for (const m of manifestData) {
    scriptsByDir.set(m.dirKey, m.scripts);
    if (m.name) scriptsByName.set(m.name, m.scripts);
  }
  const filterMatches = (name: string, pattern: string): boolean => {
    // pnpm filters match the full scoped name or the scope-stripped name.
    const bare = name.replace(/^@[^/]+\//, '');
    const re = new RegExp(
      `^${pattern.replace(/[.*+?^${}()|[\]\\]/g, (c) => (c === '*' ? '.*' : `\\${c}`))}$`
    );
    return re.test(name) || re.test(bare);
  };
  const dirInvoke = /pnpm\s+(?:-r\s+)?--dir\s+(\S+)\s+(?:run\s+)?([\w:-]+)/g;
  const filterInvoke =
    /pnpm\s+(-r\s+)?((?:--filter\s+"?[\w@/*-]+"?\s*)+)(--if-present\s+)?(?:run\s+)?([\w:-]+)/g;
  const runInvoke = /pnpm\s+run\s+([\w:-]+)/g;
  for (const m of manifestData) {
    for (const [name, value] of Object.entries(m.scripts)) {
      for (const hit of value.matchAll(runInvoke)) {
        if (!(hit[1]! in m.scripts)) {
          violations.push(
            `script "${name}" runs missing same-manifest script "${hit[1]}": ${m.relPath}`
          );
        }
      }
      for (const hit of value.matchAll(dirInvoke)) {
        const [, dir, script] = hit as unknown as [string, string, string];
        if (pnpmBuiltins.has(script)) continue;
        const target = scriptsByDir.get(dir);
        if (!target)
          violations.push(`script "${name}" --dir ${dir} is not a workspace package: ${m.relPath}`);
        else if (!(script in target))
          violations.push(
            `script "${name}" invokes missing script "${script}" in --dir ${dir}: ${m.relPath}`
          );
      }
      for (const hit of value.matchAll(filterInvoke)) {
        const recursive = hit[1] !== undefined;
        const ifPresent = hit[3] !== undefined;
        const script = hit[4]!;
        if (pnpmBuiltins.has(script)) continue;
        const patterns = [...hit[2]!.matchAll(/--filter\s+"?([\w@/*-]+)"?/g)].map((p) => p[1]!);
        const targets = [...scriptsByName.keys()].filter((n) =>
          patterns.some((p) => filterMatches(n, p))
        );
        if (targets.length === 0) {
          violations.push(
            `script "${name}" --filter ${patterns.join(' ')} matches no package: ${m.relPath}`
          );
        } else if (!recursive || ifPresent) {
          if (targets.every((n) => !(script in scriptsByName.get(n)!))) {
            violations.push(
              `script "${name}" invokes missing script "${script}" in ${targets.join(', ')}: ${m.relPath}`
            );
          }
        } else {
          for (const n of targets) {
            if (!(script in scriptsByName.get(n)!)) {
              violations.push(
                `script "${name}" recursive invocation skips "${script}" in ${n}: ${m.relPath}`
              );
            }
          }
        }
      }
    }
  }

  // Tsconfig-exclude census: every exclude pattern in the root program must
  // still match something on disk — stale entries (deleted layout trees)
  // otherwise accumulate silently and mask new pockets (TODO22 Batch 34).
  try {
    const rootConfig = JSON.parse(readFileSync(join(root, 'tsconfig.root.json'), 'utf8')) as {
      exclude?: string[];
    };
    const seenPaths = new Set<string>(['node_modules', 'dist']);
    const collect = (dir: string, prefix: string): void => {
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        if (e.name === 'node_modules' || e.name === 'dist' || e.name === '.git') continue;
        const relPath = prefix ? `${prefix}/${e.name}` : e.name;
        seenPaths.add(relPath);
        if (e.isDirectory()) collect(join(dir, e.name), relPath);
      }
    };
    collect(root, '');
    const patternToRegExp = (pattern: string): RegExp =>
      new RegExp(
        `^${pattern
          .split('**')
          .map((part) =>
            part
              .split('*')
              .map((seg) => seg.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
              .join('[^/]*')
          )
          .join('.*')}$`
      );
    for (const pattern of rootConfig.exclude ?? []) {
      const re = patternToRegExp(pattern);
      if (![...seenPaths].some((p) => re.test(p))) {
        violations.push(`tsconfig.root.json exclude matches nothing on disk: ${pattern}`);
      }
    }
  } catch {
    violations.push('tsconfig.root.json unreadable (exclude census skipped)');
  }

  // Vitest-tier census: every tier include must match a test file, and
  // every test file in the root-tier domain (`tests/`, `observe/tests/`)
  // must be covered by a tier include or cited by a manifest script —
  // an unmatched file silently runs nowhere (TODO22 Batch 35).
  const tierTestFiles = [...walk(join(root, 'tests')), ...walk(join(root, 'observe/tests'))]
    .filter((f) => /\.test\.tsx?$/.test(f))
    .map((f) => rel(root, f));
  const globToRegExp = (pattern: string): RegExp => {
    const escSeg = (s: string): string =>
      s.replace(/[.*+?^${}()|[\]\\]/g, (c) => (c === '*' ? '[^/]*' : `\\${c}`));
    let re = '^';
    let sep = '';
    for (const seg of pattern.split('/')) {
      if (seg === '**') {
        re += `${sep}(?:.*/)?`;
        sep = '';
        continue;
      }
      re += `${sep}${escSeg(seg)}`;
      sep = '/';
    }
    return new RegExp(`${re}$`);
  };
  const tierPatterns = VITEST_TIERS.flatMap((t) =>
    t.include.map((pattern) => ({ tier: t.name, pattern, re: globToRegExp(pattern) }))
  );
  for (const { tier, pattern, re } of tierPatterns) {
    if (!tierTestFiles.some((f) => re.test(f))) {
      violations.push(`vitest tier "${tier}" include matches no test file: ${pattern}`);
    }
  }
  const allScriptValues = manifestData.map((m) => Object.values(m.scripts).join('\n')).join('\n');
  // Generated tier configs exclude every other tier's includes as
  // `**/<pattern>`; a file whose path merely contains another tier's root
  // (e.g. observe/tests/contracts vs tests/contracts) is excluded from
  // its own tier too and runs nowhere despite matching its include.
  const prefixedPatterns = VITEST_TIERS.flatMap((t) =>
    t.include.map((pattern) => ({ tier: t.name, re: globToRegExp(`**/${pattern}`) }))
  );
  for (const file of tierTestFiles) {
    const matching = tierPatterns.filter(({ re }) => re.test(file));
    if (matching.length === 0) {
      if (!allScriptValues.includes(file)) {
        violations.push(`test file covered by no vitest tier or manifest script: ${file}`);
      }
      continue;
    }
    for (const { tier } of matching) {
      if (prefixedPatterns.some(({ tier: other, re }) => other !== tier && re.test(file))) {
        violations.push(
          `test file matched by tier "${tier}" but excluded by another tier's generated excludes: ${file}`
        );
        break;
      }
    }
  }

  // Tsconfig-reference census: every tsconfig's `extends`, exact `paths`
  // targets, `include`/`files` entries, and `references` must resolve on
  // disk, and every include glob must match ≥1 file — stale entries rot
  // silently in lanes nothing gates (TODO22 Batch 36). Symlinked configs
  // (tsconfig.json -> tsconfig.root.json) census once by realpath.
  const allRelFiles: string[] = [];
  const collectTrees = (dir: string, prefix: string): void => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (
        e.name === 'node_modules' ||
        e.name === 'dist' ||
        e.name === 'spacegraphjs7' ||
        e.name.startsWith('.')
      )
        continue;
      const relPath = prefix ? `${prefix}/${e.name}` : e.name;
      if (e.isDirectory()) collectTrees(join(dir, e.name), relPath);
      else allRelFiles.push(relPath);
    }
  };
  collectTrees(root, '');
  const fileSet = new Set(allRelFiles);
  interface TsconfigLike {
    extends?: string | string[];
    include?: string[];
    files?: string[];
    references?: { path: string }[];
    compilerOptions?: { paths?: Record<string, string[]> };
  }
  const seenReal = new Set<string>();
  for (const f of allRelFiles.filter((x) => /(^|\/)tsconfig[^/]*\.json$/.test(x))) {
    let real: string;
    try {
      real = realpathSync(join(root, f));
    } catch {
      violations.push(`tsconfig unreadable (reference census skipped): ${f}`);
      continue;
    }
    if (seenReal.has(real)) continue;
    seenReal.add(real);
    let cfg: TsconfigLike;
    try {
      cfg = JSON.parse(readFileSync(join(root, f), 'utf8')) as TsconfigLike;
    } catch {
      violations.push(`tsconfig unreadable (reference census skipped): ${f}`);
      continue;
    }
    const dirRel = dirname(f) === '.' ? '' : dirname(f).split(sep).join('/');
    const joined = (p: string): string =>
      normalize(dirRel ? `${dirRel}/${p}` : p)
        .split(sep)
        .join('/');
    const targetExists = (j: string): boolean =>
      fileSet.has(j) ||
      fileSet.has(`${j}.ts`) ||
      fileSet.has(`${j}.tsx`) ||
      fileSet.has(`${j}/index.ts`) ||
      fileSet.has(`${j}/index.tsx`);
    const extendsList = cfg.extends
      ? Array.isArray(cfg.extends)
        ? cfg.extends
        : [cfg.extends]
      : [];
    for (const e of extendsList) {
      if (!e.startsWith('.')) continue;
      const j = joined(e);
      if (!fileSet.has(j) && !fileSet.has(`${j}.json`)) {
        violations.push(`tsconfig extends missing on disk: ${e}: ${f}`);
      }
    }
    for (const [key, targets] of Object.entries(cfg.compilerOptions?.paths ?? {})) {
      for (const t of targets) {
        if (t.includes('*')) continue;
        if (!targetExists(joined(t))) {
          violations.push(`tsconfig path target missing on disk: ${key} -> ${t}: ${f}`);
        }
      }
    }
    for (const inc of cfg.include ?? []) {
      if (inc.includes('*')) {
        const re = globToRegExp(joined(inc));
        if (!allRelFiles.some((x) => re.test(x))) {
          violations.push(`tsconfig include matches nothing on disk: ${inc}: ${f}`);
        }
      } else if (!targetExists(joined(inc)) && !allRelFiles.some((x) => x === joined(inc))) {
        violations.push(`tsconfig include missing on disk: ${inc}: ${f}`);
      }
    }
    for (const file of cfg.files ?? []) {
      if (!fileSet.has(joined(file))) {
        violations.push(`tsconfig files entry missing on disk: ${file}: ${f}`);
      }
    }
    for (const r of cfg.references ?? []) {
      if (r.path && !targetExists(joined(r.path)) && !fileSet.has(joined(r.path))) {
        violations.push(`tsconfig reference missing on disk: ${r.path}: ${f}`);
      }
    }
  }

  // Pnpm-catalog census: every `catalog:`/`catalogs:` entry in
  // pnpm-workspace.yaml must be referenced by a workspace manifest, and
  // every `catalog:` specifier must name a declared entry — unreferenced
  // entries rot silently beside direct-version duplicates (TODO22 Batch 37).
  try {
    const wsText = readFileSync(join(root, 'pnpm-workspace.yaml'), 'utf8');
    const catalogEntries = new Map<string, Set<string>>(); // catalog id -> names
    let section: 'catalog' | 'catalogs' | null = null;
    let namedCatalog = '';
    const entryKey = /^\s+(?:"([^"]+)"|([\w./@-]+)):\s*\S/;
    for (const line of wsText.split('\n')) {
      const top = /^(\S[^:]*):/.exec(line);
      if (top && !line.startsWith(' ') && !line.startsWith('\t')) {
        section = top[1] === 'catalog' ? 'catalog' : top[1] === 'catalogs' ? 'catalogs' : null;
        namedCatalog = '';
        continue;
      }
      if (!section || !line.trim() || line.trim().startsWith('#')) continue;
      const m = entryKey.exec(line);
      if (!m) continue;
      const key = m[1] ?? m[2]!;
      const indent = line.length - line.trimStart().length;
      if (section === 'catalogs' && indent <= 2) {
        namedCatalog = key;
        continue;
      }
      const id = section === 'catalog' ? '' : namedCatalog;
      if (!catalogEntries.has(id)) catalogEntries.set(id, new Set());
      catalogEntries.get(id)!.add(key);
    }
    const referenced = new Map<string, Set<string>>();
    for (const m of manifestData) {
      for (const ref of m.catalogRefs) {
        if (!catalogEntries.get(ref.catalog)?.has(ref.name)) {
          violations.push(
            `manifest references missing pnpm catalog entry: ${ref.name} (catalog:${ref.catalog}): ${m.relPath}`
          );
        }
        if (!referenced.has(ref.catalog)) referenced.set(ref.catalog, new Set());
        referenced.get(ref.catalog)!.add(ref.name);
      }
    }
    for (const [id, names] of catalogEntries) {
      for (const name of names) {
        if (!referenced.get(id)?.has(name)) {
          violations.push(
            id
              ? `pnpm catalog "${id}" entry unreferenced: ${name}`
              : `pnpm catalog entry unreferenced: ${name}`
          );
        }
      }
    }
  } catch {
    violations.push('pnpm-workspace.yaml unreadable (catalog census skipped)');
  }

  // Pnpm-workspace ↔ lockfile census: `onlyBuiltDependencies` and
  // `minimumReleaseAgeExclude` names in pnpm-workspace.yaml must exist in
  // the lockfile's resolved packages — entries for absent packages rot
  // silently (name-level only; version-level exclusions for in-tree names
  // are deliberate pre-positioning for the age policy) (TODO22 Batch 38).
  try {
    const wsText = readFileSync(join(root, 'pnpm-workspace.yaml'), 'utf8');
    const lockText = readFileSync(join(root, 'pnpm-lock.yaml'), 'utf8');
    const pkgNameOf = (raw: string): string => {
      const bare = raw
        .trim()
        .replace(/^[']|[']$/g, '')
        .replace(/^\//, '');
      const m = /^(@[^/]+\/[^@]+|[^@]+)@/.exec(bare);
      return m ? m[1]! : bare;
    };
    const lockNames = new Set<string>();
    let inPackages = false;
    for (const line of lockText.split('\n')) {
      const top = /^(\S[^:]*):/.exec(line);
      if (top && !line.startsWith(' ') && !line.startsWith('\t')) {
        inPackages = top[1] === 'packages';
        continue;
      }
      if (!inPackages || !/^ {2}\S/.test(line) || !line.trimEnd().endsWith(':')) continue;
      lockNames.add(pkgNameOf(line.trim().replace(/:$/, '')));
    }
    const wsSectionItems = (sectionName: string): string[] => {
      const out: string[] = [];
      let on = false;
      for (const line of wsText.split('\n')) {
        const top = /^(\S[^:]*):/.exec(line);
        if (top && !line.startsWith(' ') && !line.startsWith('\t')) {
          on = top[1] === sectionName;
          continue;
        }
        if (!on) continue;
        const item = /^\s+-\s+"?([^"\s]+)"?/.exec(line);
        if (item) out.push(item[1]!);
      }
      return out;
    };
    for (const item of wsSectionItems('onlyBuiltDependencies')) {
      if (!lockNames.has(item)) {
        violations.push(`onlyBuiltDependencies entry absent from lockfile packages: ${item}`);
      }
    }
    for (const item of wsSectionItems('minimumReleaseAgeExclude')) {
      const name = pkgNameOf(item);
      if (!lockNames.has(name)) {
        violations.push(`minimumReleaseAgeExclude entry absent from lockfile packages: ${name}`);
      }
    }
  } catch {
    violations.push('pnpm-workspace.yaml/pnpm-lock.yaml unreadable (lockfile census skipped)');
  }

  // Vitest deps census: file-path entries in the base config's
  // `deps.external`/`deps.include` must exist on disk, `@senars/*` entries
  // must be generated-alias specs, and bare entries must be declared
  // dependencies — dead strings externalize/include nothing, silently
  // (TODO22 Batch 39). Scope: the hand-written root base config only
  // (tier overlays are generated; ui configs run loud lanes).
  try {
    const vcText = readFileSync(join(root, 'vitest.config.ts'), 'utf8');
    const depsBlock = /deps:\s*\{([\s\S]*?)\n\s*\},/.exec(vcText)?.[1];
    if (!depsBlock) {
      violations.push('vitest.config deps block unreadable (deps census skipped)');
    } else {
      const aliasText = readFileSync(join(root, 'vitest.aliases.ts'), 'utf8');
      const depNames = new Set(manifestData.flatMap((m) => m.depNames));
      for (const field of ['external', 'include'] as const) {
        const arr = new RegExp(`${field}:\\s*\\[([^\\]]*)\\]`).exec(depsBlock)?.[1] ?? '';
        for (const entry of [...arr.matchAll(/'([^']+)'/g)].map((m) => m[1]!)) {
          const fileLike =
            entry.startsWith('.') || (entry.includes('/') && /\.(?:ts|tsx|js|mjs)$/.test(entry));
          if (fileLike) {
            const j = normalize(entry.replace(/^\.\//, '')).split(sep).join('/');
            if (!fileSet.has(j)) {
              violations.push(`vitest.config deps.${field} path missing on disk: ${entry}`);
            }
          } else if (entry.startsWith('@senars/')) {
            if (!aliasText.includes(`find: '${entry}'`)) {
              violations.push(
                `vitest.config deps.${field} entry not in generated aliases: ${entry}`
              );
            }
          } else {
            const pkg = entry.startsWith('@') ? entry.split('/').slice(0, 2).join('/') : entry;
            if (!depNames.has(pkg)) {
              violations.push(
                `vitest.config deps.${field} entry not a declared dependency: ${entry}`
              );
            }
          }
        }
      }
    }
  } catch {
    violations.push('vitest.config unreadable (deps census skipped)');
  }

  // Storybook config census: every `.storybook/main.*` framework/addon
  // package must be declared by its owning package's manifest, and every
  // stories glob must match ≥1 file — an undeclared framework crashes the
  // lane (ungated) while a zero-match glob silently empties it
  // (TODO22 Batch 40). Scope: packages + stories globs (staticDirs may
  // point at build output).
  const expandExtglob = (pattern: string): string[] => {
    const m = /@\(([^)]+)\)/.exec(pattern);
    if (!m) return [pattern];
    return m[1]!.split('|').flatMap((alt) => expandExtglob(pattern.replace(m[0], alt)));
  };
  const storybookConfigs = [
    'ui',
    'ui-contract',
    'observe',
    ...readdirSync(join(root, 'packages')).map((p) => `packages/${p}`),
  ].flatMap((pkgDir) =>
    ['main.ts', 'main.js', 'main.mjs']
      .map((name) => `${pkgDir}/.storybook/${name}`)
      .filter((p) => existsSync(join(root, p)))
  );
  for (const f of storybookConfigs) {
    const cfgText = readFileSync(join(root, f), 'utf8');
    const pkgManifest = JSON.parse(
      readFileSync(join(root, dirname(dirname(f)), 'package.json'), 'utf8')
    ) as { dependencies?: Record<string, string>; devDependencies?: Record<string, string> };
    const declared = new Set([
      ...Object.keys(pkgManifest.dependencies ?? {}),
      ...Object.keys(pkgManifest.devDependencies ?? {}),
    ]);
    const framework = /framework:\s*\{[^}]*name:\s*'([^']+)'/.exec(cfgText)?.[1];
    const addonsBlock = /addons:\s*\[([^\]]*)\]/.exec(cfgText)?.[1] ?? '';
    const addonNames = [...addonsBlock.matchAll(/'([^']+)'/g)].map((m) => m[1]!);
    for (const name of [framework, ...addonNames].filter((n): n is string => Boolean(n))) {
      if (!declared.has(name)) {
        violations.push(`storybook config package not declared: ${name}: ${f}`);
      }
    }
    const storiesBlock = /stories:\s*\[([^\]]*)\]/.exec(cfgText)?.[1] ?? '';
    const configDir = dirname(f).split(sep).join('/');
    for (const pat of [...storiesBlock.matchAll(/'([^']+)'/g)].map((m) => m[1]!)) {
      const joinedPat = normalize(`${configDir}/${pat}`).split(sep).join('/');
      const matches = expandExtglob(joinedPat).some((p) =>
        allRelFiles.some((x) => globToRegExp(p).test(x))
      );
      if (!matches) {
        violations.push(`storybook stories glob matches nothing: ${pat}: ${f}`);
      }
    }
  }

  // Ui vite heavyDeps census: every package named by the hand-written
  // `heavyDeps` external list in ui/vite.config.ts must be live — declared
  // by some workspace manifest, present in the lockfile (transitive-live),
  // or a generated ui alias spec (vendored spacegraphjs) — dead strings
  // externalize nothing, silently (TODO22 Batch 42). Scope: the
  // `heavyDeps` array only (exact package-name semantics); the
  // `id.includes` substring chains elsewhere in the config match
  // transitive-graph ids and scope prefixes, a different liveness rule.
  try {
    const viteText = readFileSync(join(root, 'ui/vite.config.ts'), 'utf8');
    const heavyBlock = /heavyDeps\s*=\s*\[([^\]]*)\]/.exec(viteText)?.[1];
    if (!heavyBlock) {
      violations.push('ui/vite.config heavyDeps block unreadable (heavyDeps census skipped)');
    } else {
      const depNames = new Set(manifestData.flatMap((m) => m.depNames));
      const uiAliasText = readFileSync(join(root, 'ui/vite.aliases.ts'), 'utf8');
      const lockText = readFileSync(join(root, 'pnpm-lock.yaml'), 'utf8');
      const lockHas = (pkg: string): boolean =>
        lockText.includes(`/${pkg}@`) ||
        lockText.includes(`\n  ${pkg}@`) ||
        lockText.includes(`\n  '${pkg}@`);
      const aliasHas = (pkg: string): boolean =>
        uiAliasText.includes(`find: '${pkg}'`) || uiAliasText.includes(`find: '${pkg}/`);
      const seenPkgs = new Set<string>();
      for (const entry of [...heavyBlock.matchAll(/'([^']+)'/g)].map((m) => m[1]!)) {
        const bare = entry.replace(/\/$/, '');
        const pkg = bare.startsWith('@')
          ? bare.split('/').slice(0, 2).join('/')
          : bare.split('/')[0]!;
        if (seenPkgs.has(pkg)) continue;
        seenPkgs.add(pkg);
        if (!depNames.has(pkg) && !lockHas(pkg) && !aliasHas(pkg)) {
          violations.push(`ui/vite.config heavyDeps entry not a live package: ${pkg}`);
        }
      }
    }
  } catch {
    violations.push('ui/vite.config unreadable (heavyDeps census skipped)');
  }

  // Biome includes census: every `includes` list in biome.json (files +
  // overrides) must be duplicate-free, every positive pattern must match
  // ≥1 file, and every exact (non-glob) negation must resolve on disk or
  // be a gitignored generated-output path — duplicate and stale entries
  // rot silently beside the surviving pattern (TODO22 Batch 43). Scope:
  // positives + exact negations; `!**/…` glob negations name generated
  // segment trees (node_modules/dist/…) whose liveness rule differs.
  try {
    const biome = JSON.parse(readFileSync(join(root, 'biome.json'), 'utf8')) as {
      files?: { includes?: string[] };
      overrides?: { includes?: string[] }[];
    };
    const gitignoreText = readFileSync(join(root, '.gitignore'), 'utf8');
    const includeLists = [
      biome.files?.includes,
      ...(biome.overrides ?? []).map((o) => o.includes),
    ].filter((l): l is string[] => Array.isArray(l));
    for (const list of includeLists) {
      const seen = new Set<string>();
      for (const entry of list) {
        if (seen.has(entry)) {
          violations.push(`biome includes duplicate entry: ${entry}`);
          continue;
        }
        seen.add(entry);
        const negated = entry.startsWith('!');
        const pattern = negated ? entry.slice(1) : entry;
        if (!negated) {
          const live = pattern === '**' || allRelFiles.some((f) => globToRegExp(pattern).test(f));
          if (!live) {
            violations.push(`biome includes pattern matches no file: ${entry}`);
          }
        } else if (!/[*?[{]/.test(pattern)) {
          if (!existsSync(join(root, pattern)) && !gitignoreText.includes(pattern)) {
            violations.push(
              `biome includes negation target missing on disk and not gitignored: ${entry}`
            );
          }
        }
      }
    }
  } catch {
    violations.push('biome.json unreadable (biome includes census skipped)');
  }

  // Tsdown external census: every package named by a tsdown/tsup config's
  // `external` list must be live — declared by some workspace manifest or
  // lockfile-present — dead strings externalize nothing, silently (TODO22
  // Batch 44; resolves the S142 deferral). Scope: the three hand-written
  // configs (observe/ui/packages). One reasoned survivor stays:
  // `@vitejs/devtools/config` names vite's optional peer devtools config,
  // imported dynamically at runtime and documented intentional in
  // ui/tsup.config.ts; it is neither declared nor installed. The survivor
  // is stale-guarded like ZERO_REF_ALLOWLIST (flagged if it vanishes from
  // its config or becomes live by the rule).
  const tsdownExternalAllowlist: Record<string, string> = {
    '@vitejs/devtools/config':
      'vite optional-peer devtools config (runtime dynamic import; documented in ui/tsup.config.ts)',
  };
  try {
    const tsdownConfigs = [
      'observe',
      'ui',
      ...readdirSync(join(root, 'packages')).map((p) => `packages/${p}`),
    ].flatMap((dir) =>
      ['tsdown.config.ts', 'tsup.config.ts', 'tsdown.config.js', 'tsup.config.js']
        .map((name) => `${dir}/${name}`)
        .filter((p) => existsSync(join(root, p)))
    );
    const depNames = new Set(manifestData.flatMap((m) => m.depNames));
    const lockText = readFileSync(join(root, 'pnpm-lock.yaml'), 'utf8');
    const lockHas = (pkg: string): boolean =>
      lockText.includes(`/${pkg}@`) ||
      lockText.includes(`\n  ${pkg}@`) ||
      lockText.includes(`\n  '${pkg}@`);
    const seenAllowlist = new Set<string>();
    for (const f of tsdownConfigs) {
      const cfgText = readFileSync(join(root, f), 'utf8');
      const extBlock = /external\s*:\s*\[([^\]]*)\]/.exec(cfgText)?.[1] ?? '';
      for (const entry of [...extBlock.matchAll(/'([^']+)'/g)].map((m) => m[1]!)) {
        const bare = entry.replace(/\/$/, '');
        const pkg = bare.startsWith('@')
          ? bare.split('/').slice(0, 2).join('/')
          : bare.split('/')[0]!;
        const live = depNames.has(pkg) || lockHas(pkg);
        if (entry in tsdownExternalAllowlist) {
          seenAllowlist.add(entry);
          if (live) {
            violations.push(
              `tsdown external allowlist entry now live by rule (stale): ${entry}: ${f}`
            );
          }
          continue;
        }
        if (!live) {
          violations.push(`tsdown external entry not a live package: ${entry}: ${f}`);
        }
      }
    }
    for (const [entry, reason] of Object.entries(tsdownExternalAllowlist)) {
      if (!seenAllowlist.has(entry)) {
        violations.push(
          `stale tsdown external allowlist entry (${reason}): ${entry} not in any tsdown config`
        );
      }
    }
  } catch {
    violations.push('tsdown config unreadable (tsdown external census skipped)');
  }

  // Local-binary invocation census (Batch 48): every executed command
  // resolves its binary from this tree. A registry reach (`npx`, `pnpx`,
  // `pnpm dlx`) makes a build or test input unpinned — the version is
  // whatever the registry serves on that run — and fails offline. Manifest
  // scripts, shell scripts, and spawn calls are all censused. Provisioning
  // wrappers stay allowlisted: they install an external CLI that is not a
  // dependency of this tree, and are not build inputs.
  // Submodule trees are pinned by their own commits and lockfiles: their
  // manifests are not this tree's build inputs, and editing them would fork
  // the vendored upstream — the gitlink is the pin.
  const submodulePaths = existsSync(join(root, '.gitmodules'))
    ? [...readFileSync(join(root, '.gitmodules'), 'utf8').matchAll(/^\s*path\s*=\s*(.+)$/gm)].map(
        (m) => m[1]!.trim()
      )
    : [];
  const inSubmodule = (file: string): boolean =>
    submodulePaths.some((p) => file === p || file.startsWith(`${p}/`));
  const invocationAllowlist: Record<string, string> = {
    'package.json#pi:install': 'provisions the external `pi` CLI (not a tree dependency)',
    'scripts/pi-agent.sh': 'runs the provisioned external `pi` CLI wrapper',
  };
  const registryReach = /(?:^|[\s;&|(])(?:npx|pnpx|pnpm[ \t]+dlx)[ \t]/;
  const shellFiles: string[] = [];
  const collectShell = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (
          !/^(node_modules|dist|\.turbo|\.shadow|\.publish-stage|\.git|coverage)$/.test(entry.name)
        ) {
          collectShell(full);
        }
      } else if (entry.name.endsWith('.sh')) shellFiles.push(full);
    }
  };
  collectShell(root);
  const invocationSites: [string, string][] = [
    ...Object.entries(pkg.scripts).map(([name, value]): [string, string] => [
      `package.json#${name}`,
      value,
    ]),
    ...manifestData
      .filter((m) => m.relPath !== 'package.json')
      .flatMap((m) =>
        Object.entries(m.scripts).map(([name, value]): [string, string] => [
          `${m.relPath}#${name}`,
          value,
        ])
      ),
    // Sibling `ui/*` packages install their own tree and are outside
    // `scriptManifests`; their scripts still run.
    ...readdirSync(join(root, 'ui'), { withFileTypes: true })
      .filter(
        (e) =>
          e.isDirectory() &&
          existsSync(join(root, 'ui', e.name, 'package.json')) &&
          !inSubmodule(`ui/${e.name}`)
      )
      .flatMap((e) => {
        const path = `ui/${e.name}/package.json`;
        const { scripts = {} } = JSON.parse(readFileSync(join(root, path), 'utf8')) as {
          scripts?: Record<string, string>;
        };
        return Object.entries(scripts).map(([name, value]): [string, string] => [
          `${path}#${name}`,
          value,
        ]);
      }),
    ...shellFiles
      .filter((file) => !inSubmodule(rel(root, file)))
      .map((file): [string, string] => [rel(root, file), readFileSync(file, 'utf8')]),
  ];
  const seenInvocationAllowlist = new Set<string>();
  for (const [key, value] of [
    ...invocationSites,
    ...spawnRegistrySites.filter((f) => !inSubmodule(f)).map((f): [string, string] => [f, 'npx ']),
  ]) {
    if (!registryReach.test(value)) continue;
    if (key in invocationAllowlist) {
      seenInvocationAllowlist.add(key);
      continue;
    }
    violations.push(`registry-reaching invocation (use the local binary / \`pnpm exec\`): ${key}`);
  }
  for (const [key, reason] of Object.entries(invocationAllowlist)) {
    if (!seenInvocationAllowlist.has(key)) {
      violations.push(`stale invocation allowlist entry (${reason}): ${key} no longer reaches`);
    }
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
