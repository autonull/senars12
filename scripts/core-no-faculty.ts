#!/usr/bin/env tsx
/**
 * The kernel does not import any faculty (TODO15 K1).
 *
 * The kernel names ports, never providers: a faculty registry reaches the
 * kernel only as a structural port type (`EnvFacultyRegistry` in
 * `src/kernel/env.ts`), satisfied by the population-side registry. There is
 * no type-only exemption — a type-only import is still a dependency the
 * boundary is refusing, same reasoning as `core:no-lm`.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { report } from './lib/core/verdicts.ts';

const ROOTS = ['src/kernel', 'packages/kernel/src'];
const FACULTY_SEGMENT = /(^|\/)faculties(\/|$)/;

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
      .filter(({ specifier }) => FACULTY_SEGMENT.test(specifier.replace(/\.js$/, '')))
      .map(({ specifier, line }) => ({ at: `${file}:${line}`, specifier }))
  )
);

report('core:no-faculty', violations, {
  lines: (v) => [`[${v.specifier}] ${v.at}`, '  kernel code must not import a faculty; use a structural port type in kernel/env.ts'],
  remedy:
    'Remedy: depend on the port (EnvFacultyRegistry), not the provider. The population-side registry structurally satisfies it; composition roots wire the instance (TODO15 §1.5).',
});
console.log('core:no-faculty ok — no kernel module imports a faculty');
