/**
 * K2 (TODO20 Phase 9): generate Mermaid architecture diagrams from real imports.
 * Emits folder-level graphs (module directory → module directory edges) for nar
 * internals plus a public-surface view (barrels → top-level folders). Checked
 * into docs/architecture/ so drift is reviewable; CI can diff the output.
 */
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { excludingGenerated, sourceFiles } from './lib/codegen/source-scan.ts';
import { ROOT } from './lib/core/root.ts';

const SRC = join(ROOT, 'src');
const OUT_DIR = join(ROOT, 'docs/architecture');

const walk = (dir: string): string[] => sourceFiles(dir, excludingGenerated('peggy-generated'));

const KERNEL_SRC = join(ROOT, 'packages', 'kernel', 'src');

const IMPORT_RE = /from\s+['"]([^'"]+)['"]/g;

/** Folder an alias specifier names: the package head (`@senars/kernel/x` -> `kernel`). */
const aliasFolder = (spec: string): string | null =>
  spec.startsWith('@senars/')
    ? (spec.slice('@senars/'.length).split('/')[0] ?? null)
    : null;

/** folder of a file relative to src ('' for root files); unknown targets → null */
function resolveTarget(fromFile: string, spec: string): string | null {
  const target = join(dirname(fromFile), spec).replace(/\.js$/, '.ts');
  try {
    return statSync(target).isFile() ? target : null;
  } catch {
    try {
      return statSync(`${target}/index.ts`).isFile() ? `${target}/index.ts` : null;
    } catch {
      return null;
    }
  }
}

/** folder of a file relative to src ('' for root files); packages/kernel/src is `kernel` */
const folderOf = (file: string): string => {
  const rel = relative(KERNEL_SRC, file);
  if (!rel.startsWith('..')) return 'kernel';
  return dirname(relative(SRC, file));
};

function collectEdges(): Map<string, Set<string>> {
  const edges = new Map<string, Set<string>>();
  for (const file of [...walk(SRC), ...walk(KERNEL_SRC)]) {
    const from = folderOf(file);
    const src = readFileSync(file, 'utf-8');
    for (const m of src.matchAll(IMPORT_RE)) {
      const spec = m[1]!;
      const alias = aliasFolder(spec);
      const to = alias ?? (resolveTarget(file, spec) ? folderOf(resolveTarget(file, spec)!) : null);
      if (!to || to === from) continue;
      if (!edges.has(from)) edges.set(from, new Set());
      edges.get(from)!.add(to);
    }
  }
  return edges;
}

const sanitize = (s: string): string => s.replace(/[^a-z0-9_-]/gi, '_') || 'root';

function mermaid(edges: Map<string, Set<string>>, keep: (folder: string) => boolean): string {
  const nodes = new Set<string>();
  for (const [from, tos] of edges) {
    if (keep(from)) nodes.add(from);
    for (const to of tos) if (keep(to)) nodes.add(to);
  }
  const lines = ['graph TD'];
  for (const n of [...nodes].sort()) lines.push(`  ${sanitize(n)}["${n || 'src (root)'}"]`);
  for (const from of [...nodes].sort())
    for (const to of [...(edges.get(from) ?? [])].sort())
      if (nodes.has(to)) lines.push(`  ${sanitize(from)} --> ${sanitize(to)}`);
  return `${lines.join('\n')}\n`;
}

const all = collectEdges();
const internal = mermaid(all, () => true);
// Public view: only the module directories reachable at the nar surface (kernel + subsystem folders).
const KERNEL_ONLY = (f: string) => f === '' || f === 'kernel';
const kernelEdges = new Map<string, Set<string>>(
  [...all].map(([from, tos]) => [from, new Set([...tos].filter(KERNEL_ONLY))])
);
const kernel = mermaid(kernelEdges, KERNEL_ONLY);

mkdirSync(OUT_DIR, { recursive: true });
writeFileSync(join(OUT_DIR, 'nar-modules.mmd'), internal);
writeFileSync(join(OUT_DIR, 'kernel-boundaries.mmd'), kernel);
writeFileSync(
  join(OUT_DIR, 'README.md'),
  `# Architecture Diagrams

Generated from real imports by \`pnpm docs:architecture\` (\`scripts/generate-architecture.ts\`).
Do not edit by hand — regenerate and review the diff.

- \`nar-modules.mmd\` — folder-level import graph of all \`src\` modules.
- \`kernel-boundaries.mmd\` — the kernel boundary view: kernel plus root surface only.

Render with any Mermaid viewer (GitHub renders \`.mmd\` in markdown fences).
`
);
console.log(`docs:architecture ok — ${all.size} source folders, 2 diagrams written`);
