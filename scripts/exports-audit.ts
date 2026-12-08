#!/usr/bin/env tsx

/**
 * Consumer-aware export audit (TODO20 A1 + TODO13 Phase 3).
 *
 * Two modes of operation:
 *  1. Default (--check-imports): Verify every import in test/src files has a
 *     corresponding export in the target package's package.json.
 *  2. --strict: Also verify every export in package.json has at least one
 *     in-repo consumer (original A1 gate).
 *
 * Wildcard subpaths (`./x/*`) match by prefix.
 * Exit code is non-zero on any violation.
 */

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseFlags } from '@senars/util/cli';
import { entryTargets, readExports } from './lib/codegen/pkg.ts';
import { ROOT } from './lib/core/root.ts';

/** Directories scanned for consumers (relative to repo root). */
const CONSUMER_DIRS = [
  'src',
  'nar/src',
  'io/src',
  'core/src',
  'metta/src',
  'ui/src',
  'tests',
  'examples',
  'benchmarks',
];

/**
 * Documented public API: exports that are the product surface even without an
 * in-repo consumer. Anything NOT here needs a real consumer (strict mode).
 */
const PUBLIC_API: Record<string, string[]> = {
  nar: [
    '.',
    './config',
    './config.js',
    './core',
    './core.js',
    './kernel',
    './kernel.js',
    './kernel/*',
    './memory/*',
    './rules/*',
    './terms/*',
    './tools/*',
    './lm/*',
    './*.js',
  ],
  util: ['.'],
  core: [
    '.',
    './agent',
    './agent/*',
    './memory',
    './cognitive-thread',
    './agent/pipeline',
    './agent/types',
  ],
  io: ['.'],
  metta: ['.'],
  ui: ['.', './client/*', './framework', './server', './server/*', './scenarios'],
  'ui-webllm': ['./webllm'],
  'ui-components': [
    '.',
    './core',
    './capabilities',
    './components',
    './presets',
    './contracts',
    './schematics',
    './framework',
  ],
  observe: [
    '.',
    './schema',
    './programs',
    './run',
    './record',
    './checks',
    './review',
    './report',
    './task',
    './verify',
    './diff',
    './promote',
    './cli',
    './commands',
    './tour',
    './bundle',
    './export',
    './replay',
    './drift',
    './nightly',
    './metrics',
    './extensions',
    './di-module',
    './di-tokens',
    './*.js',
  ],
  lm: [
    '.',
    './admit',
    './admit.js',
    './context',
    './context.js',
    './enrichment',
    './enrichment.js',
    './env-config',
    './env-config.js',
    './feedback',
    './feedback.js',
    './interfaces',
    './interfaces.js',
    './json',
    './json.js',
    './lm-service',
    './lm-service.js',
    './provider-runtime',
    './provider-runtime.js',
    './provider-seams',
    './provider-seams.js',
    './providers',
    './providers.js',
    './repair-judge',
    './repair-judge.js',
    './rule',
    './rule.js',
    './rule-builders',
    './rule-builders.js',
    './rule-templates',
    './rule-templates.js',
    './rule-selectors',
    './rule-selectors.js',
    './runtime',
    './runtime.js',
    './schemas',
    './schemas.js',
    './service',
    './service.js',
    './shadow-validation',
    './shadow-validation.js',
    './system-one',
    './system-one.js',
    './task-weights',
    './task-weights.js',
    './in-cycle-inventory',
    './in-cycle-inventory.js',
    './embedding-runtime',
    './embedding-runtime.js',
    './index',
    './index.js',
    './LMRule',
    './LMRule.js',
    './lm-rule-factory',
    './lm-rule-factory.js',
    './system-one/*',
    './rule/*',
    './rule-templates/*',
    './rule-selectors/*',
    './rule-builders/*',
    './runtime/*',
    './schemas/*',
    './service/*',
    './providers/*',
    './context/*',
    './*.js',
  ],
};

interface Options {
  packages: string[];
  verbose: boolean;
  checkImports: boolean;
  strict: boolean;
}

const parseArgs = (): Options => {
  const { has, list } = parseFlags();
  return {
    packages: list('--packages', ['ui', 'ui-webllm', 'ui-components', 'observe', 'nar', 'lm']),
    verbose: has('--verbose'),
    checkImports: !has('--no-imports'),
    strict: has('--strict'),
  };
};

const consumerDirs = CONSUMER_DIRS.filter((d) => existsSync(join(ROOT, d)));
/** Workspace directory for an audited package name. */
const packageDir = (pkg: string): string =>
  pkg === 'ui'
    ? 'ui'
    : existsSync(join(ROOT, 'packages', pkg, 'package.json'))
      ? `packages/${pkg}`
      : pkg.startsWith('ui-')
        ? `packages/${pkg}`
        : pkg;

const loadConsumerSources = (root: string, dirs: string[]): string[] => {
  const out = execFileSync('grep', ['-rl', 'from', ...dirs], {
    cwd: root,
    maxBuffer: 64 * 1024 * 1024,
    encoding: 'utf-8',
  });
  return out
    .split('\n')
    .filter(Boolean)
    .filter((f) => !f.endsWith('.too_slow'));
};

/** Find all files that import a given package subpath. */
const findConsumers = (root: string, sources: string[], pkg: string, sub: string): string[] => {
  const name = sub === '.' ? '' : sub.replace(/^\.\//, '').replace(/\/\*$/, '');
  const prefix = `@senars/${pkg}${name ? `/${name}` : ''}`;
  return sources.filter((file) => {
    const text = readFileSync(join(root, file), 'utf-8');
    const re = new RegExp(
      sub === '.' ? `['"]${prefix}['"]` : `['"]${prefix.replace(/\./g, '\\.')}(/[^'"]*)?['"]`
    );
    return re.test(text);
  });
};

/** Check if a subpath is covered by an export entry (handles wildcards). */
const isSubpathExported = (exports: Record<string, unknown>, subpath: string): boolean => {
  if (exports[subpath]) return true;
  // Check wildcard exports: ./foo/* covers ./foo/bar
  for (const exp of Object.keys(exports)) {
    if (exp.endsWith('/*')) {
      const prefix = exp.slice(0, -1); // ./foo/
      if (subpath.startsWith(prefix)) return true;
    }
  }
  return false;
};

/** Extract all @senars/* imports from a file. */
const extractImports = (file: string): string[] => {
  const text = readFileSync(file, 'utf-8');
  const imports: string[] = [];
  const re = /from\s+['"]@senars\/([^'"]+)['"]/g;
  const matches = text.matchAll(re);
  for (const m of matches) {
    imports.push(`@senars/${m[1]}`);
  }
  return imports;
};

/** Parse an import like @senars/ui/server/config-schema into {pkg: 'ui', sub: './server/config-schema'} */
const parseImport = (imp: string): { pkg: string; sub: string } | null => {
  const m = imp.match(/^@senars\/([^/]+)\/?(.*)$/);
  if (!m) return null;
  const pkg = m[1]!;
  const sub = m[2] ? `./${m[2]}` : '.';
  return { pkg, sub };
};

/** Audit that every import has a corresponding export. */
const auditImports = (root: string, packages: string[], consumerDirs: string[]): string[] => {
  const sources = loadConsumerSources(root, consumerDirs);
  const violations: string[] = [];

  // Build export map for all packages
  const exportMap = new Map<string, Record<string, unknown>>();
  for (const pkg of packages) {
    const exports = readExports(root, packageDir(pkg));
    exportMap.set(pkg, exports);
  }

  // Check each source file's imports
  for (const file of sources) {
    const imports = extractImports(join(root, file));
    for (const imp of imports) {
      const parsed = parseImport(imp);
      if (!parsed) continue;
      const { pkg, sub } = parsed;
      const exports = exportMap.get(pkg);
      if (!exports) {
        // Package not in our audit list (e.g., internal src/ packages)
        continue;
      }
      if (!isSubpathExported(exports, sub)) {
        violations.push(
          `${file}: imports "${imp}" but "${pkg}" package.json exports does not declare "${sub}"`
        );
      }
    }
  }
  return violations;
};

/** Audit that every export has a consumer (strict mode) - legacy function for backwards compat. */
export const auditPackages = (
  root: string,
  packages: string[],
  consumerDirs: string[] = CONSUMER_DIRS.filter((d) => existsSync(join(root, d)))
): string[] => {
  const sources = loadConsumerSources(root, consumerDirs);
  const violations: string[] = [];

  for (const pkg of packages) {
    const exports = readExports(root, packageDir(pkg));
    if (Object.keys(exports).length === 0) continue;
    const allowlist = PUBLIC_API[pkg] ?? [];

    for (const sub of Object.keys(exports)) {
      const consumers = findConsumers(root, sources, pkg, sub);
      if (consumers.length === 0 && !allowlist.includes(sub)) {
        violations.push(`${pkg}: export "${sub}" has no consumer and is not in PUBLIC_API`);
      }
    }
  }
  return violations;
};

/** Audit that every export has a consumer (strict mode) - new internal function. */
const auditExports = (root: string, packages: string[], consumerDirs: string[]): string[] => {
  const sources = loadConsumerSources(root, consumerDirs);
  const violations: string[] = [];

  for (const pkg of packages) {
    const exports = readExports(root, packageDir(pkg));
    if (Object.keys(exports).length === 0) continue;
    const allowlist = PUBLIC_API[pkg] ?? [];

    for (const sub of Object.keys(exports)) {
      const consumers = findConsumers(root, sources, pkg, sub);
      if (consumers.length === 0 && !allowlist.includes(sub)) {
        violations.push(`${pkg}: export "${sub}" has no consumer and is not in PUBLIC_API`);
      }
    }
  }
  return violations;
};

const main = (): void => {
  const { packages, verbose, checkImports, strict } = parseArgs();

  let totalViolations = 0;

  if (checkImports) {
    const importViolations = auditImports(ROOT, packages, consumerDirs);
    if (importViolations.length > 0) {
      console.error(`✗ exports-audit (imports): ${importViolations.length} violation(s)`);
      for (const v of importViolations) console.error(`  - ${v}`);
      totalViolations += importViolations.length;
    } else if (verbose) {
      console.log(`✓ exports-audit (imports): all imports have corresponding exports`);
    }
  }

  if (strict) {
    const exportViolations = auditExports(ROOT, packages, consumerDirs);
    if (exportViolations.length > 0) {
      console.error(`✗ exports-audit (strict): ${exportViolations.length} violation(s)`);
      for (const v of exportViolations) console.error(`  - ${v}`);
      totalViolations += exportViolations.length;
    } else if (verbose) {
      console.log(`✓ exports-audit (strict): all exports have consumers`);
    }
  }

  if (totalViolations > 0) {
    process.exit(1);
  }

  if (!checkImports && !strict) {
    console.log('No checks enabled. Use --check-imports (default) or --strict.');
  } else if (totalViolations === 0) {
    console.log('✓ exports-audit ok');
  }
};

main();
