/**
 * Module-resolution declaration (TODO16 §1.1/P1) — the ONE alias
 * declaration every consumer derives from:
 *
 *   - `tsconfig.paths.json` + `ui/tsconfig.paths.json`   (tsc)
 *   - `vitest.aliases.ts`                                (vitest)
 *   - `ui/vite.aliases.ts`                               (vite/storybook)
 *
 * Regenerate with `pnpm aliases:generate`; `pnpm aliases:probe` fails on
 * stale copies or dangling targets. A hand edit to a generated table is a
 * defect, not a style choice.
 *
 * Derivation: every workspace package contributes `@senars/<pkg>` →
 * `<dir>/src/index.ts`, `@senars/<pkg>/*` → `<dir>/src/*`, and one exact
 * per source module (plus the module's directory form for `index.ts`
 * files). The root `src/` tree is the legacy `@senars/core` package.
 * `scripts/` is `@senars/scripts/*`. Everything that does not fit that
 * pattern is a declared shim below — legacy specifiers scheduled for
 * deletion as importers migrate (§1.1), each with its one canonical target.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { ROOT } from './core/root.ts';

export interface AliasDecl {
  /** Import specifier, e.g. `@senars/kernel/truth`. */
  readonly spec: string;
  /** Repository-relative target path (posix separators). */
  readonly target: string;
}

const posix = (p: string): string => p.split(sep).join('/');

/** Workspace package directories (pnpm-workspace.yaml), root-relative. */
const packageDirs = (): string[] => {
  const dirs: string[] = [];
  for (const entry of ['packages', 'ui-contract', 'observe']) {
    const base = join(ROOT, entry);
    if (!existsSync(base)) continue;
    if (entry !== 'packages') {
      dirs.push(entry);
      continue;
    }
    for (const child of readdirSync(base, { withFileTypes: true })) {
      if (child.isDirectory()) dirs.push(`packages/${child.name}`);
    }
  }
  dirs.push('ui');
  return dirs;
};

interface WorkspacePackage {
  readonly short: string;
  readonly dir: string;
  readonly srcDir: string;
}

const workspacePackages = (): WorkspacePackage[] =>
  packageDirs()
    .map((dir) => {
      const manifest = join(ROOT, dir, 'package.json');
      if (!existsSync(manifest)) return undefined;
      const name = (JSON.parse(readFileSync(manifest, 'utf8')) as { name?: string }).name;
      if (!name?.startsWith('@senars/')) return undefined;
      return { short: name.slice('@senars/'.length), dir, srcDir: `${dir}/src` };
    })
    .filter((p): p is WorkspacePackage => p !== undefined);

/** Source modules of a srcDir: relative specifier suffix → target file. */
const sourceModules = (srcDir: string): AliasDecl['target'][] => {
  const abs = join(ROOT, srcDir);
  if (!existsSync(abs)) return [];
  const walk = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) return entry.name === 'node_modules' ? [] : walk(full);
      if (!/\.tsx?$/.test(entry.name)) return [];
      if (/\.(test|spec|stories)\.tsx?$/.test(entry.name) || entry.name.endsWith('.d.ts'))
        return [];
      return [posix(relative(ROOT, full))];
    });
  return walk(abs).sort();
};

/** Exact aliases derived from package layout (no hand entries). */
export const derivedAliases = (): AliasDecl[] => {
  const out: AliasDecl[] = [];
  const fromSrc = (specPrefix: string, srcDir: string): void => {
    for (const target of sourceModules(srcDir)) {
      const rel = target.slice(srcDir.length + 1).replace(/\.tsx?$/, '');
      out.push({ spec: `${specPrefix}/${rel}`, target });
      if (rel.endsWith('/index')) {
        out.push({ spec: `${specPrefix}/${rel.slice(0, -'/index'.length)}`, target });
      }
    }
  };
  for (const pkg of workspacePackages()) {
    fromSrc(`@senars/${pkg.short}`, pkg.srcDir);
    if (existsSync(join(ROOT, pkg.srcDir, 'index.ts'))) {
      out.push({ spec: `@senars/${pkg.short}`, target: `${pkg.srcDir}/index.ts` });
    }
  }
  // Root src/ tree: the legacy `@senars/core` + `@senars/nar` entry.
  fromSrc('@senars/core', 'src');
  out.push({ spec: '@senars/core', target: 'src/index.ts' });
  out.push({ spec: '@senars/index', target: 'src/index.ts' });
  // scripts/ helpers.
  fromSrc('@senars/scripts', 'scripts');
  return out;
};

/**
 * Declared legacy shims — specifiers that do not fit the package pattern.
 * One canonical target each across tsc/vitest/vite (the three hand copies
 * previously diverged, e.g. `@senars/core/verify-derivation`).
 */
export const SHIM_ALIASES: readonly AliasDecl[] = [
  { spec: '@senars/agent/createCognitiveThread', target: 'packages/agent/src/cognitive-thread.ts' },
  { spec: '@senars/bin', target: 'packages/bin/src' },
  { spec: '@senars/bin/lib', target: 'packages/bin/src/lib' },
  { spec: '@senars/commands/CommandRegistry', target: 'packages/commands/src/registry.ts' },
  { spec: '@senars/constants', target: 'packages/util/src/constants.ts' },
  { spec: '@senars/core/budget', target: 'packages/budget/src/index.ts' },
  { spec: '@senars/core/lens-schema', target: 'packages/protocol/src/lens-schema.ts' },
  { spec: '@senars/core/protocol', target: 'packages/protocol/src/index.ts' },
  { spec: '@senars/core/schemas', target: 'packages/schemas/src/index.ts' },
  {
    spec: '@senars/core/verify-derivation',
    target: 'packages/verification/src/verify-derivation.ts',
  },
  { spec: '@senars/eval/arcade-trace.js', target: 'packages/eval/src/arcade-trace.ts' },
  { spec: '@senars/eval/brier-harness.js', target: 'packages/eval/src/brier-harness.ts' },
  { spec: '@senars/eval/session-state.js', target: 'packages/eval/src/session-state.ts' },
  { spec: '@senars/focus/GameFocus.js', target: 'packages/focus/src/GameFocus.ts' },
  { spec: '@senars/game/createGridWorldGame', target: 'packages/game/src/impls/GridWorldGame.ts' },
  { spec: '@senars/governance/PolicyEngine', target: 'packages/governance/src/pipeline.ts' },
  { spec: '@senars/kernel/GateRegistry', target: 'packages/governance/src/gates/GateRegistry.ts' },
  {
    spec: '@senars/kernel/KernelActionGate',
    target: 'packages/governance/src/gates/KernelActionGate.ts',
  },
  {
    spec: '@senars/kernel/KernelBudgetGate',
    target: 'packages/governance/src/gates/KernelBudgetGate.ts',
  },
  {
    spec: '@senars/kernel/KernelPerceptionGate',
    target: 'packages/governance/src/gates/KernelPerceptionGate.ts',
  },
  {
    spec: '@senars/kernel/KernelRewardGate',
    target: 'packages/governance/src/gates/KernelRewardGate.ts',
  },
  { spec: '@senars/kernel/gate-base', target: 'packages/governance/src/gates/gate-base.ts' },
  { spec: '@senars/kernel/interfaces', target: 'packages/governance/src/gates/interfaces.ts' },
  { spec: '@senars/kernel/terms', target: 'packages/terms/src/kernel-terms/index.ts' },
  {
    spec: '@senars/kernel/terms/codec/narsese',
    target: 'packages/terms/src/kernel-terms/codec/narsese.ts',
  },
  { spec: '@senars/kernel/terms/intern', target: 'packages/terms/src/kernel-terms/intern.ts' },
  { spec: '@senars/lm/system-one', target: 'packages/lm/src/system-one' },
  { spec: '@senars/memory/Memory', target: 'packages/memory/src/memory.ts' },
  { spec: '@senars/metta-runtime', target: 'packages/metta/src/index.ts' },
  { spec: '@senars/nar', target: 'src/index.ts' },
  { spec: '@senars/nar-execution', target: 'packages/nar/src/nar-execution.ts' },
  { spec: '@senars/nar-io', target: 'packages/nar/src/nar-io.ts' },
  { spec: '@senars/nar-lm', target: 'packages/nar/src/nar-lm.ts' },
  { spec: '@senars/nar-presets', target: 'packages/nar/src/nar-presets.ts' },
  { spec: '@senars/nar/agent/builder', target: 'packages/agent/src/builder.ts' },
  { spec: '@senars/nar/agent/compaction', target: 'packages/agent/src/compaction.ts' },
  { spec: '@senars/nar/agent/index', target: 'packages/agent/src/index.ts' },
  { spec: '@senars/nar/bag', target: 'packages/bag/src/index.ts' },
  { spec: '@senars/nar/capability/ontology', target: 'packages/capability/src/ontology.ts' },
  { spec: '@senars/nar/capability/space', target: 'packages/capability/src/space.ts' },
  { spec: '@senars/nar/cognitive', target: 'packages/cognitive/src/index.ts' },
  {
    spec: '@senars/nar/cognitive/impls/CognitiveRegistry',
    target: 'packages/cognitive/src/impls/CognitiveRegistry.ts',
  },
  { spec: '@senars/nar/cooperation/delegation', target: 'packages/cooperation/src/delegation.ts' },
  { spec: '@senars/nar/decision/index', target: 'packages/decision/src/index.ts' },
  { spec: '@senars/nar/drives', target: 'packages/drives/src/index.ts' },
  { spec: '@senars/nar/errors/index', target: 'packages/errors/src/index.ts' },
  { spec: '@senars/nar/game', target: 'packages/game/src/index.ts' },
  { spec: '@senars/nar/lm', target: 'packages/lm/src/index.ts' },
  { spec: '@senars/nar/memory/links', target: 'packages/memory/src/links/index.ts' },
  { spec: '@senars/nar/memory/memory', target: 'packages/memory/src/memory.ts' },
  { spec: '@senars/nar/metrics', target: 'packages/metrics/src/index.ts' },
  { spec: '@senars/nar/metrics/prometheus', target: 'packages/metrics/src/prometheus.ts' },
  { spec: '@senars/nar/nar/config', target: 'packages/nar/src/config.ts' },
  { spec: '@senars/nar/nar/core', target: 'packages/nar/src/core.ts' },
  { spec: '@senars/nar/nl', target: 'packages/nl/src/index.ts' },
  { spec: '@senars/nar/query', target: 'packages/query/src/index.ts' },
  { spec: '@senars/nar/reason', target: 'packages/reason/src/index.ts' },
  { spec: '@senars/nar/reflex', target: 'packages/reflex/src/index.ts' },
  { spec: '@senars/nar/rlfp', target: 'packages/rlfp/src/index.ts' },
  { spec: '@senars/nar/rules', target: 'packages/rules/src/index.ts' },
  {
    spec: '@senars/nar/rules/extended/comparison-ext',
    target: 'packages/rules/src/extended/comparison-ext.ts',
  },
  {
    spec: '@senars/nar/rules/impls/registration',
    target: 'packages/rules/src/impls/registration.ts',
  },
  {
    spec: '@senars/nar/rules/impls/rule-builder',
    target: 'packages/rules/src/impls/rule-builder.ts',
  },
  { spec: '@senars/nar/task/input', target: 'packages/task/src/input.ts' },
  { spec: '@senars/nar/terms', target: 'packages/terms/src/index.ts' },
  { spec: '@senars/nar/terms/index', target: 'packages/terms/src/index.ts' },
  { spec: '@senars/nar/terms/operators', target: 'packages/terms/src/operators.ts' },
  { spec: '@senars/nar/tools', target: 'packages/tools/src/index.ts' },
  {
    spec: '@senars/nar/tools/adapters/filesystem',
    target: 'packages/tools/src/adapters/filesystem.ts',
  },
  {
    spec: '@senars/nar/tools/adapters/self/context',
    target: 'packages/tools/src/adapters/self/context.ts',
  },
  { spec: '@senars/nar/tools/impls/Registry', target: 'packages/tools/src/impls/Registry.ts' },
  { spec: '@senars/nar/tools/schemas', target: 'packages/tools/src/schemas.ts' },
  { spec: '@senars/otel/index.js', target: 'packages/otel/src/index.ts' },
  {
    spec: '@senars/reflex/EpsilonGreedyReflex.js',
    target: 'packages/reflex/src/EpsilonGreedyReflex.ts',
  },
  { spec: '@senars/reflex/Reflex.js', target: 'packages/reflex/src/Reflex.ts' },
  { spec: '@senars/reflex/adapters.js', target: 'packages/reflex/src/adapters.ts' },
  {
    spec: '@senars/schemas/cognitive-events/mintCognitiveEvent',
    target: 'packages/schemas/src/cognitive-events.ts',
  },
  {
    spec: '@senars/schemas/cognitive-events/validateCognitiveEvent',
    target: 'packages/schemas/src/cognitive-events.ts',
  },
  { spec: '@senars/schemas/lens-schema', target: 'packages/protocol/src/lens-schema.ts' },
  { spec: '@senars/scripts/lib', target: 'scripts/lib' },
  { spec: '@senars/system-one-wiring', target: 'packages/nar/src/system-one-wiring.ts' },
  { spec: '@senars/terms/operators.js', target: 'packages/terms/src/operators.ts' },
  { spec: '@senars/terms/truth.js', target: 'packages/terms/src/truth.ts' },
  { spec: '@senars/transport', target: 'packages/io/src/index.ts' },
  { spec: '@senars/types/primitives', target: 'packages/util/src/primitives.ts' },
  { spec: '@senars/types/truth', target: 'packages/terms/src/truth.ts' },
  { spec: '@senars/ui/framework', target: 'ui/src/client/framework/index.ts' },
  { spec: '@senars/ui/scenarios', target: 'ui/src/server/scenarios.ts' },
  { spec: '@senars/util/errors', target: 'packages/util/src/error.ts' },
  { spec: '@senars/util/event-bus', target: 'packages/events/src/event-bus.ts' },
  { spec: '@senars/util/events', target: 'packages/events/src/signal.ts' },
  { spec: '@senars/util/memory', target: 'packages/memory/src/in-memory-session-manager.ts' },
  {
    spec: '@senars/util/memory/in-memory-session-manager',
    target: 'packages/memory/src/in-memory-session-manager.ts',
  },
  { spec: '@senars/util/types/cognitive', target: 'packages/types/src/cognitive.ts' },
  { spec: '@senars/util/types/memory', target: 'packages/types/src/memory.ts' },
  { spec: '@senars/util/types/transport', target: 'packages/types/src/transport.ts' },
  { spec: '@senars/util/utils/unify', target: 'packages/util/src/unify.ts' },
  { spec: '@senars/utils', target: 'packages/util/src/index.ts' },
  { spec: '@senars/utils/similarity', target: 'packages/util/src/similarity.ts' },
  { spec: 'lit/decorators', target: 'ui/node_modules/lit/decorators.js' },
  { spec: 'lit/decorators.js', target: 'ui/node_modules/lit/decorators.js' },
  { spec: 'lit/static-html', target: 'ui/node_modules/lit/static-html.js' },
  { spec: 'lit/static-html.js', target: 'ui/node_modules/lit/static-html.js' },
  // SpaceGraphJS submodule roots (pattern shims below carry subpaths).
  // Restored after P1 generation dropped the hand-carried regex aliases
  // (§1.8: the submodule is the one engine source behind the adapter).
  { spec: 'spacegraphjs', target: 'ui/spacegraphjs7/src/index.ts' },
  { spec: '@spacegraphjs/turn-map', target: 'ui/spacegraphjs7/packages/turn-map/src/turnMap.ts' },
  { spec: '@spacegraphjs/shared', target: 'ui/spacegraphjs7/packages/shared/src/types.ts' },
  { spec: '@spacegraphjs/renderer', target: 'ui/spacegraphjs7/packages/renderer/src/index.ts' },
  {
    spec: '@spacegraphjs/svg-renderer',
    target: 'ui/spacegraphjs7/packages/svg-renderer/src/index.ts',
  },
];

/**
 * Pattern shims beyond the per-package `/* -> src/*` rule. In exact-alias
 * consumers (vitest/vite) these expand per source module.
 */
export const PATTERN_SHIMS: readonly AliasDecl[] = [
  { spec: '@senars/kernel/terms/*', target: 'packages/terms/src/kernel-terms/*' },
  { spec: '@senars/nar/nar/*', target: 'packages/nar/src/*' },
  { spec: '@senars/metta-runtime/*', target: 'packages/metta/src/*' },
  { spec: '@senars/transport/*', target: 'packages/io/src/*' },
  { spec: '@senars/utils/*', target: 'packages/util/src/*' },
  { spec: '@senars/core/schemas/*', target: 'packages/schemas/src/*' },
  { spec: '@senars/bin/lib/*', target: 'packages/bin/src/lib/*' },
  { spec: 'spacegraphjs/*', target: 'ui/spacegraphjs7/src/*' },
  { spec: '@spacegraphjs/shared/*', target: 'ui/spacegraphjs7/packages/shared/src/*' },
  { spec: '@spacegraphjs/renderer/*', target: 'ui/spacegraphjs7/packages/renderer/src/*' },
  { spec: '@spacegraphjs/turn-map/*', target: 'ui/spacegraphjs7/packages/turn-map/src/*' },
  { spec: '@spacegraphjs/svg-renderer/*', target: 'ui/spacegraphjs7/packages/svg-renderer/src/*' },
];

/** Exact aliases contributed by pattern shims (one per source module). */
const patternShimAliases = (): AliasDecl[] => {
  const out: AliasDecl[] = [];
  for (const shim of PATTERN_SHIMS) {
    const srcDir = shim.target.replace(/\/\*$/, '');
    const specPrefix = shim.spec.replace(/\/\*$/, '');
    for (const target of sourceModules(srcDir)) {
      const rel = target.slice(srcDir.length + 1).replace(/\.tsx?$/, '');
      out.push({ spec: `${specPrefix}/${rel}`, target });
      if (rel.endsWith('/index')) {
        out.push({ spec: `${specPrefix}/${rel.slice(0, -'/index'.length)}`, target });
      }
    }
  }
  return out;
};

/** All exact aliases (derived + shims win), longest spec first for prefix matching. */
export const allExactAliases = (): AliasDecl[] => {
  const bySpec = new Map<string, string>();
  for (const a of derivedAliases()) bySpec.set(a.spec, a.target);
  for (const a of patternShimAliases()) bySpec.set(a.spec, a.target);
  for (const a of SHIM_ALIASES) bySpec.set(a.spec, a.target);
  return [...bySpec.entries()]
    .map(([spec, target]) => ({ spec, target }))
    .sort((a, b) => b.spec.length - a.spec.length || a.spec.localeCompare(b.spec));
};

/** tsconfig `paths` table: per-package patterns + root/shim exacts. */
export const tsconfigPaths = (prefix: './' | '../'): Record<string, string[]> => {
  const paths: Record<string, string[]> = {};
  const exacts = new Map<string, string>();
  for (const a of [...derivedAliases(), ...SHIM_ALIASES]) {
    if (a.spec.includes('*') || !a.spec.startsWith('@senars/')) continue;
    // tsconfig needs only package roots + shims; per-module exacts are
    // covered by the `/*` patterns (tsc extension/index probing).
    const isPackageRoot = /^@senars\/[^/]+$/.test(a.spec);
    const isShim = SHIM_ALIASES.some((s) => s.spec === a.spec);
    if (isPackageRoot || isShim) exacts.set(a.spec, a.target);
  }
  for (const [spec, target] of [...exacts.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    paths[spec] = [`${prefix}${target}`];
  }
  for (const pkg of workspacePackages()) {
    paths[`@senars/${pkg.short}/*`] = [`${prefix}${pkg.srcDir}/*`];
  }
  paths['@senars/core/*'] = [`${prefix}src/*`];
  // Runtime-only patterns (spacegraphjs/@spacegraphjs) stay out of tsconfig:
  // mapping them pulls submodule sources into typecheck programs whose flags
  // they were never written against; vite/vitest exacts carry them instead.
  for (const shim of PATTERN_SHIMS) {
    if (!shim.spec.startsWith('@senars/')) continue;
    paths[shim.spec] = [`${prefix}${shim.target}`];
  }
  return paths;
};

const GENERATED_HEADER =
  '// GENERATED by `pnpm aliases:generate` from scripts/lib/aliases.ts — do not edit by hand.\n';

/** `vitest.aliases.ts` (repo root): exact aliases + `.js` variants + lit shims. */
export const renderVitestAliases = (): string => {
  const entries = allExactAliases().flatMap((a) => {
    const base = `{ find: '${a.spec}', replacement: path.resolve(import.meta.dirname, './${a.target}') }`;
    return a.spec.endsWith('.js')
      ? [base]
      : [
          base,
          `{ find: '${a.spec}.js', replacement: path.resolve(import.meta.dirname, './${a.target}') }`,
        ];
  });
  return (
    GENERATED_HEADER +
    `import path from 'node:path';\n\nexport const aliases = [\n${entries.join(',\n')},\n];\n`
  );
};

/** Regex aliases the ui vite table has always carried (ui-contract entry points). */
const UI_REGEX_ALIASES = [
  `{ find: /^@senars\\/ui-contract\\/modulation$/, replacement: resolve(root, '../ui-contract/src/modulation/index.ts') }`,
  `{ find: /^@senars\\/ui-contract\\/framework$/, replacement: resolve(root, '../ui-contract/src/framework/index.ts') }`,
  `{ find: /^@senars\\/ui-contract\\/core$/, replacement: resolve(root, '../ui-contract/src/core/index.ts') }`,
];

/** `ui/vite.aliases.ts`: the browser/storybook table over the same declaration. */
export const renderUiViteAliases = (): string => {
  const entries = allExactAliases().flatMap((a) => {
    const base = `{ find: '${a.spec}', replacement: resolve(root, '../${a.target}') }`;
    return a.spec.endsWith('.js')
      ? [base]
      : [base, `{ find: '${a.spec}.js', replacement: resolve(root, '../${a.target}') }`];
  });
  return (
    GENERATED_HEADER +
    `import { dirname, resolve } from 'node:path';\nimport { fileURLToPath } from 'node:url';\n\nconst root = dirname(fileURLToPath(import.meta.url));\n\nexport const resolveAliases = [\n${UI_REGEX_ALIASES.join(',\n')},\n${entries.join(',\n')},\n];\n`
  );
};

/** Every generated alias table, keyed by repo-relative path. */
export const renderAliasTables = (): Record<string, string> => ({
  'tsconfig.paths.json': `${JSON.stringify(
    {
      extends: './tsconfig.base.json',
      compilerOptions: { paths: tsconfigPaths('./') },
    },
    null,
    2
  )}\n`,
  'ui/tsconfig.paths.json': `${JSON.stringify(
    {
      extends: '../tsconfig.base.json',
      compilerOptions: { paths: tsconfigPaths('../') },
    },
    null,
    2
  )}\n`,
  'vitest.aliases.ts': renderVitestAliases(),
  'ui/vite.aliases.ts': renderUiViteAliases(),
});
