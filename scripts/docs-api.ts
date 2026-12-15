#!/usr/bin/env tsx
/**
 * API documentation generator (TODO20 A2).
 *
 * Renders `docs/api/<pkg>.md` from each @senars/* package's exports map:
 * per subpath, the exported symbol names (from the entry source) plus their
 * leading JSDoc summary. Dependency-light — TypeDoc is blocked on TypeScript 7
 * (typedoc 0.28 requires ts ≤5); revisit when typedoc gains TS7 support.
 */

import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { entryTargets, readExports } from './lib/codegen/pkg.ts';
import { ROOT } from './lib/core/root.ts';

/** Documented packages as {manifest dir, doc name} — dirs track the current
 * layout (`packages/<name>/`, root barrel as `core`); stale root-relative
 * dirs rendered nothing after the package moves (TODO22 Batch 46). */
const PACKAGES: { dir: string; name: string }[] = [
  { dir: 'packages/nar', name: 'nar' },
  { dir: '.', name: 'core' },
  { dir: 'packages/util', name: 'util' },
  { dir: 'packages/io', name: 'io' },
  { dir: 'packages/metta', name: 'metta' },
];
const OUT = join(ROOT, 'docs', 'api');

type ExportEntry = string | { import?: string; types?: string; default?: string };

const entryFileOf = (pkg: string, entry: ExportEntry): string | null => {
  const target = typeof entry === 'string' ? entry : (entry.import ?? entry.types ?? entry.default);
  if (!target) return null;
  const src = target
    .replace(/^\.\/dist\//, './src/')
    .replace(/\.js$/, '.ts')
    .replace(/\.d\.ts$/, '.ts');
  const path = join(ROOT, pkg, src);
  if (existsSync(path)) {
    try {
      if (statSync(path).isDirectory()) {
        const index = join(path, 'index.ts');
        return existsSync(index) ? index : null;
      }
    } catch {
      return null;
    }
    return path;
  }
  // Wildcard or missing target: no single entry file to document.
  return null;
};


/** Resolve an `@senars/<pkg>/<rest>` specifier to its source file, if it exists. */
const resolveAlias = (spec: string): string | null => {
  if (!spec.startsWith('@senars/')) return null;
  const rest = spec.slice('@senars/'.length).replace(/\.js$/, '.ts');
  const [head, ...tail] = rest.split('/');
  const rel = tail.join('/');
  const candidates = [
    join(ROOT, 'packages', head!, 'src', rel),
    join(ROOT, 'src', head!, rel),
  ];
  for (const c of candidates) {
    if (existsSync(c) && statSync(c).isFile()) return c;
    const idx = join(c, 'index.ts');
    if (existsSync(idx)) return idx.replace(/\.ts$/, '.ts');
  }
  return null;
};

/** One-hop resolution of `export { ... } from './x.js'` targets. */
const resolveRef = (fromFile: string, ref: string): string | null => {
  if (!ref.startsWith('.')) return null;
  let target = join(fromFile, '..', ref.replace(/\.js$/, '.ts'));
  if (!target.endsWith('.ts')) target = join(target, 'index.ts');
  if (target === fromFile || !existsSync(target) || !target.endsWith('.ts')) return null;
  try {
    if (!statSync(target).isFile()) return null;
  } catch {
    return null;
  }
  return target;
};

const followReexport = (
  fromFile: string,
  names: string[],
  seen: Set<string>
): Map<string, string> => {
  const text = readFileSync(fromFile, 'utf-8');
  const summaries = new Map<string, string>();
  const re = /export\s*\{([^}]*)\}\s*from\s*['"]([^'"]+)['"]/g;
  for (const m of text.matchAll(re)) {
    const ref = m[2]!;
    const target = ref.startsWith('.')
      ? join(fromFile, '..', ref.replace(/\.js$/, '.ts').replace(/\/index\.ts$/, '/index.ts'))
      : resolveAlias(ref);
    if (!target || !existsSync(target)) continue;
    const targetSummary = new Map(describeEntry(target).map((s) => [s.name, s.summary]));
    for (const raw of m[1]!.split(',')) {
      const name = raw
        .trim()
        .split(/\s+as\s+/)
        .pop()!
        .trim();
      const summary = targetSummary.get(name);
      if (summary && !summaries.has(name)) summaries.set(name, summary);
    }
  }
  return summaries;
};

/** Exported symbol names + first JSDoc summary line from a source file. */
const describeEntry = (file: string): Array<{ name: string; summary: string }> => {
  if (!statSync(file).isFile()) {
    console.error(`  ! skipping non-file entry: ${file}`);
    return [];
  }
  const text = readFileSync(file, 'utf-8');
  const out: Array<{ name: string; summary: string }> = [];
  const exportRe =
    /^export (?:async )?(?:const|function|class|interface|type|enum)\s+([A-Za-z0-9_]+)/gm;
  // The body must not span a `*/`, or a doc comment on an interface field
  // swallows the next declaration and is attributed to it.
  const jsdocRe =
    /\/\*\*((?:(?!\*\/)[\s\S])*?)\*\/\s*(?:export\s+)?(?:async\s+)?(?:const|function|class|interface|type|enum)\s+[A-Za-z0-9_]+/g;
  const summaries = new Map<string, string>();
  for (const m of text.matchAll(jsdocRe)) {
    const decl = /(?:export )?(?:const|function|class|interface|type|enum)\s+([A-Za-z0-9_]+)/.exec(
      m[0].slice(m[0].lastIndexOf('export') >= 0 ? m[0].indexOf('export') : 0)
    );
    const name =
      decl?.[1] ??
      /(?:const|function|class|interface|type|enum)\s+([A-Za-z0-9_]+)/.exec(m[0].slice(-80))?.[1];
    if (!name || summaries.has(name)) continue;
    const summary = m[1]!
      .split('\n')
      .map((l) => l.replace(/^\s*\*\s?/, '').trim())
      .filter((l) => l && !l.startsWith('@'))[0];
    if (summary) summaries.set(name, summary);
  }
  for (const m of text.matchAll(exportRe)) {
    out.push({ name: m[1]!, summary: summaries.get(m[1]!) ?? '' });
  }
  // Re-exports: pull summaries through one hop so barrels document too.
  const reexportNames = [...text.matchAll(/export\s*\{([^}]*)\}\s*from\s*['"][^'"]+['"]/g)]
    .flatMap((m) => m[1]!.split(','))
    .map((raw) =>
      raw
        .trim()
        .split(/\s+as\s+/)
        .pop()!
        .trim()
    )
    .filter(Boolean);
  const viaReexport = followReexport(file, reexportNames, new Set([file]));
  for (const name of reexportNames) {
    if (out.some((s) => s.name === name)) continue;
    out.push({ name, summary: viaReexport.get(name) ?? '' });
  }
  return out;
};

const main = (): void => {
  const outputs = new Map<string, string>();
  let entries = 0;
  for (const { dir, name } of PACKAGES) {
    const exports = readExports(ROOT, dir);
    if (Object.keys(exports).length === 0) continue;
    const lines: string[] = [`# @senars/${name} — public API`, ''];
    const pushEntry = (label: string, file: string | null): void => {
      lines.push(`## \`${label}\``);
      if (!file) {
        lines.push('', '_Dynamic subpath (no single entry file)._');
      } else {
        const symbols = describeEntry(file);
        entries += symbols.length;
        if (symbols.length === 0) lines.push('', '_Re-export barrel._');
        else
          for (const { name: sym, summary } of symbols)
            lines.push('', `- \`${sym}\`${summary ? ` — ${summary}` : ''}`);
      }
      lines.push('');
    };
    const walkTs = (d: string): string[] =>
      existsSync(d)
        ? readdirSync(d, { withFileTypes: true }).flatMap((e) => {
            const p = join(d, e.name);
            return e.isDirectory()
              ? walkTs(p)
              : /\.tsx?$/.test(e.name) &&
                  !/\.(test|spec|stories)\./.test(e.name) &&
                  !e.name.endsWith('.d.ts')
                ? [p]
                : [];
          })
        : [];
    for (const [sub, entry] of Object.entries(exports)) {
      if (sub.includes('*')) {
        // Wildcard subpath ('./*'): enumerate the target tree per file —
        // the exports map alone no longer names subpaths (Batch 46).
        const target = entryTargets(entry).find((t) => t.includes('*'));
        if (!target) {
          pushEntry(sub, null);
          continue;
        }
        const srcDir = join(ROOT, dir, target.slice(0, target.indexOf('*')));
        for (const f of walkTs(srcDir).sort()) {
          const rel = relative(srcDir, f)
            .replace(/\.tsx?$/, '')
            .replace(/\/index$/, '');
          if (rel === 'index') continue; // covered by the '.' entry
          pushEntry(`./${rel}`, f);
        }
        continue;
      }
      pushEntry(sub, entryFileOf(dir, entry));
    }
    outputs.set(`${name}.md`, lines.join('\n'));
  }
  /** `--check` exits 1 on stale or orphaned artifacts (wired into the check gate group). */
  if (process.argv.includes('--check')) {
    let stale = false;
    for (const [name, content] of outputs) {
      const target = join(OUT, name);
      if (!existsSync(target) || readFileSync(target, 'utf8') !== content) {
        console.error(`docs:api FAILED — docs/api/${name} is stale; run \`pnpm docs:api\``);
        stale = true;
      }
    }
    for (const f of existsSync(OUT) ? readdirSync(OUT).filter((x) => x.endsWith('.md')) : []) {
      if (!outputs.has(f)) {
        console.error(
          `docs:api FAILED — docs/api/${f} is orphaned (no rendered package); run \`pnpm docs:api\``
        );
        stale = true;
      }
    }
    if (stale) process.exit(1);
    console.log(`✓ docs:api — ${outputs.size} package docs fresh (${entries} symbols)`);
    return;
  }
  mkdirSync(OUT, { recursive: true });
  for (const [name, content] of outputs) writeFileSync(join(OUT, name), content);
  console.log(
    `✓ docs:api — wrote ${PACKAGES.length} package docs (${entries} symbols) to docs/api/`
  );
};

main();
