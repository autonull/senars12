/**
 * The `nar` core may not import the induction layer (TODO29.a §5.2).
 *
 * One rule, two entry points: `core:no-lm` is the focused gate a change can run
 * by itself, and `deps:direction` reports the same violations in its own ledger,
 * because a rule that lives in one script is a rule the other script's author
 * does not know about.
 *
 * **The cycle path is the core.** Not all of `nar/src`: `facade/`, `nl/`,
 * `agent/` and `system-one-wiring.ts` are assembly, which is what
 * `induction:inventory` prints when it says "everything else is assembly or
 * agent-side". Policing all of `nar` would have demanded a seventh package;
 * policing the cycle path makes the *reasoning cycle* unable to reach the layer,
 * which is the property the plan wants and the one that can be structural.
 *
 * The prefix list is the one the inventory declares (`CYCLE_PATH_PREFIXES`), not
 * a second copy: a rule and the census that measures it cannot disagree if they
 * read the same array.
 */

import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { CYCLE_PATH_PREFIXES } from '@senars/lm/in-cycle-inventory';
import { ROOT } from '../core/root.ts';
import { importEdges } from './imports.ts';
import { lineAt, sourceFiles } from './source-scan.ts';

const NAR_SRC = join(ROOT, 'packages/nar/src');
const LAYER_PREFIX = join(ROOT, 'packages/lm/src');

/** Whether `absolutePath` is *inside* the layer — which is exempt, being not a consumer of itself. */
export const isLayerInternal = (absolutePath: string): boolean =>
  absolutePath.startsWith(LAYER_PREFIX);

/** Whether `absolutePath` is on the cycle path, per the inventory's own declaration. */
export const isCyclePath = (absolutePath: string): boolean =>
  CYCLE_PATH_PREFIXES.some((prefix) => absolutePath.startsWith(join(ROOT, prefix)));

/**
 * Where a specifier lands inside the nar package, or `null` when it is neither a
 * relative path nor a workspace subpath — a bare package specifier is somebody
 * else's boundary, and `@senars/util` is not the layer.
 */
export const resolveInNar = (from: string, specifier: string): string | null => {
  let target: string | null = null;
  if (specifier.startsWith('@senars/nar/')) {
    target = join(NAR_SRC, specifier.slice('@senars/nar/'.length));
  } else if (specifier.startsWith('@senars/lm/')) {
    target = join(LAYER_PREFIX, specifier.slice('@senars/lm/'.length));
  } else if (specifier === '@senars/lm') {
    target = LAYER_PREFIX;
  } else if (specifier.startsWith('@senars/')) {
    const [head, ...rest] = specifier.slice('@senars/'.length).split('/');
    target = join(ROOT, 'packages', head!, 'src', ...rest);
  } else if (specifier.startsWith('.')) {
    target = resolve(dirname(from), specifier);
  }
  return target === null ? null : target.replace(/\.js$/, '');
};

export interface CoreLayerViolation {
  /** Repo-relative, `file:line`. */
  readonly at: string;
  readonly specifier: string;
  readonly dynamic: boolean;
}

/** One cycle-path file's violations. `from` is absolute; `source` is its text. */
export const coreLayerViolations = (from: string, source: string): CoreLayerViolation[] =>
  importEdges(source).flatMap((edge) => {
    const target = resolveInNar(from, edge.specifier);
    if (target === null || !target.startsWith(LAYER_PREFIX) || isLayerInternal(from)) return [];
    return [
      {
        at: `${from.slice(ROOT.length + 1)}:${lineAt(source, edge.offset)}`,
        specifier: edge.specifier,
        dynamic: edge.dynamic,
      },
    ];
  });

/** Every cycle-path source file, so a rule over them is written once. */
export const scanCoreLayerSourceFiles = (): string[] =>
  CYCLE_PATH_PREFIXES.flatMap((prefix) => {
    const target = join(ROOT, prefix);
    if (prefix.endsWith('.ts')) return existsSync(target) ? [target] : [];
    return existsSync(target) ? sourceFiles(target).filter(isCyclePath) : [];
  });

/** Every violation on the tree, cycle path only. */
export const scanCoreLayer = (): CoreLayerViolation[] =>
  scanCoreLayerSourceFiles().flatMap((file) =>
    coreLayerViolations(file, readFileSync(file, 'utf-8'))
  );

/** The paragraph a failed core-layer scan prints under its findings. */
export const coreLayerRemedy = (violations: readonly CoreLayerViolation[]): string =>
  [
    '  a cycle-path module imports the induction layer:',
    ...violations.map(
      (v) => `  ${v.at} — ${v.dynamic ? `import('${v.specifier}')` : `imports '${v.specifier}'`}`
    ),
    '',
    '  The core declares what it needs: a `ModelRule` (packages/rules/src/types.ts), a',
    '  `TextGenerator` (packages/ports/src), an `EmbeddingRuntime` source',
    '  (packages/memory/src/embedding.ts). Take the dependency through one of those, or',
    '  move the call out of the cycle path.',
  ].join('\n');
