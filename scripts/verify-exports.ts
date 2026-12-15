#!/usr/bin/env tsx
/**
 * Export-boundary verification.
 *
 * Verifies that every `exports` subpath declared in each `@senars/*` package's
 * package.json resolves to a real file on disk. This catches the class of
 * "stale export" bug where a file was deleted/moved but its package.json
 * `exports` entry was left dangling (e.g. the `core/events` / `ui/agent-bridge`
 * regressions fixed during the NEXT.clean plan).
 *
 * It intentionally does NOT enforce which symbols a package may export — that
 * requires static analysis of the type graph and is out of scope. This is a
 * cheap, dependency-free guard for the most common regression.
 *
 * Exit code is non-zero when any dangling export is found, so it can be wired
 * as a CI gate.
 */

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { entryTargets, readPackageJson } from './lib/codegen/pkg.ts';
import { ROOT as root } from './lib/core/root.ts';
import { PUBLISHABLE_DIRS } from './lib/publishable.ts';

// Coverage = the publishable-set declaration (TODO16 P2) union the
// packages/* census: an unpublished package's exports are still resolved
// by every workspace consumer, so a dangling entry there is the same
// defect class. Previously ['util', 'core', 'ui'] resolved against the
// root, so util/core were silently skipped (missing dirs) and only ui
// was actually checked.
const PACKAGES = [
  ...new Set([
    ...PUBLISHABLE_DIRS,
    ...readdirSync(join(root, 'packages'), { withFileTypes: true })
      .filter((e) => e.isDirectory() && existsSync(join(root, 'packages', e.name, 'package.json')))
      .map((e) => `packages/${e.name}`),
  ]),
];

function isDirectory(p: string): boolean {
  try {
    return statSync(p).isDirectory();
  } catch {
    return false;
  }
}

/**
 * A wildcard target like `./src/agent/*.ts` is a glob, not a literal file.
 * Resolve the static prefix (everything before `*.ts`) and verify that base
 * directory exists — the package may export any concrete module beneath it.
 */
function resolveTarget(pkgRoot: string, target: string): { abs: string; isWildcard: boolean } {
  const abs = join(pkgRoot, target);
  const idx = target.indexOf('*');
  if (idx === -1) return { abs, isWildcard: false };
  const base = join(pkgRoot, target.slice(0, idx));
  return { abs: base, isWildcard: true };
}

function checkPackage(pkgDir: string): string[] {
  const pkg = readPackageJson(root, pkgDir);
  if (!pkg) return [];
  const problems: string[] = [];
  const pkgRoot = join(root, pkgDir);

  // Legacy entry fields resolve too (whenever `exports` is absent they are
  // the whole resolution), except build-output targets under `dist/` —
  // those exist only after a publish build, never in a fresh checkout.
  for (const field of ['main', 'types'] as const) {
    const target = pkg[field];
    if (target && !target.startsWith('./dist/') && !existsSync(join(pkgRoot, target))) {
      problems.push(`${pkgDir}: "${field}" -> "${target}" does not exist`);
    }
  }

  for (const [subpath, entry] of Object.entries(pkg.exports ?? {})) {
    const targets = entryTargets(entry);
    if (targets.length === 0) {
      problems.push(`${pkgDir}: export "${subpath}" has no resolvable target`);
      continue;
    }
    for (const target of targets) {
      const { abs, isWildcard } = resolveTarget(pkgRoot, target);
      if (!existsSync(abs)) {
        problems.push(`${pkgDir}: export "${subpath}" -> "${target}" does not exist`);
        continue;
      }
      if (!isWildcard && isDirectory(abs)) {
        problems.push(
          `${pkgDir}: export "${subpath}" -> "${target}" resolves to a directory, not a file`
        );
      }
    }
  }
  return problems;
}

const allProblems: string[] = [];
for (const pkg of PACKAGES) {
  const problems = checkPackage(pkg);
  if (problems.length > 0) {
    allProblems.push(...problems);
  } else {
    console.log(`ok  ${pkg}`);
  }
}

if (allProblems.length > 0) {
  console.error('\nFAILED: dangling package exports detected:');
  for (const p of allProblems) console.error(`  - ${p}`);
  process.exit(1);
}

console.log('\nAll package export subpaths resolve to real files.');
