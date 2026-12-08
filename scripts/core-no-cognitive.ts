#!/usr/bin/env tsx
/**
 * Zero-cognitive-dep scan: the kernel imports no cognitive segment (TODO15 K1/S1.4).
 *
 * The kernel names ports, never providers: a faculty registry reaches the
 * kernel only as a structural port type (`EnvFacultyRegistry` in
 * `packages/kernel/src/env.ts`), satisfied by the population-side registry.
 * The forbidden segments are the cognitive layers — `faculties`, `lm`,
 * `logics`, `nar`, `metta` — by specifier segment, so relative and alias
 * spellings both trip it. There is no type-only exemption — a type-only
 * import is still a dependency the boundary is refusing, same reasoning as
 * `core:no-lm`.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { report } from './lib/core/verdicts.ts';

const ROOTS = ['src/kernel', 'packages/kernel/src'];
const FORBIDDEN_SEGMENTS = ['faculties', 'lm', 'logics', 'nar', 'metta'] as const;
const segmentPattern = (segment: string): RegExp => new RegExp(`(^|\\/)${segment}(\\/|$)`);
const FORBIDDEN = FORBIDDEN_SEGMENTS.map(segmentPattern);

const sourceFiles = (dir: string): string[] =>
  existsSync(dir)
    ? readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
        e.isDirectory()
          ? sourceFiles(join(dir, e.name))
          : e.name.endsWith('.ts') && !e.name.endsWith('.d.ts')
            ? [join(dir, e.name)]
            : []
      )
    : [];

const specifiersOf = (source: string): { specifier: string; line: number }[] =>
  [...source.matchAll(/(?:from\s+|import\s*\(?\s*|export\s+[^'"]*from\s+)['"]([^'"]+)['"]/g)].map(
    (m) => ({ specifier: m[1]!, line: source.slice(0, m.index).split('\n').length })
  );

const violations = ROOTS.flatMap((root) =>
  sourceFiles(root).flatMap((file) =>
    specifiersOf(readFileSync(file, 'utf8'))
      .filter(({ specifier }) => FORBIDDEN.some((re) => re.test(specifier.replace(/\.js$/, ''))))
      .map(({ specifier, line }) => ({ at: `${file}:${line}`, specifier }))
  )
);

report('core:no-cognitive', violations, {
  lines: (v) => [`[${v.specifier}] ${v.at}`, '  kernel code must not import a cognitive segment (faculties/lm/logics/nar/metta); use a structural port type in kernel/env.ts'],
  remedy:
    'Remedy: depend on the port (EnvFacultyRegistry), not the provider. The population-side registry structurally satisfies it; composition roots wire the instance (TODO15 §1.5).',
});
console.log('core:no-cognitive ok — no kernel module imports a cognitive segment');
