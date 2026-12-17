/**
 * TODO27 Tier 2 (O3-lite): the gates in `@senars/governance/src/gates/` are
 * boundary-checked in place — no `@senars/gates` package. This test walks
 * every gates module's import specifiers statically and asserts the honest
 * dependency surface: schemas/errors/util/kernel/budget/terms/nl only.
 * Reasoning and learning engines (NAL, logics, MeTTa, loop, LM, memory,
 * agent, game/RL) must never be imported by the gate layer.
 */

import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const GATES_DIR = join(process.cwd(), 'packages/governance/src/gates');

/** Top-level `@senars/<pkg>` segments the gate layer is allowed to depend on. */
const ALLOWED_PACKAGES = new Set(['budget', 'errors', 'kernel', 'nl', 'schemas', 'terms', 'util']);

const listGateFiles = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? listGateFiles(join(dir, entry.name))
      : entry.name.endsWith('.ts')
        ? [join(dir, entry.name)]
        : []
  );

const importsOf = (file: string): string[] => [
  ...readFileSync(file, 'utf-8').matchAll(/(?:from\s+|import\s+)['"]([^'"]+)['"]/g),
].map((m) => m[1]!);

describe('gates boundary (TODO27 Tier 2)', () => {
  const files = listGateFiles(GATES_DIR);
  const specifiers = files.flatMap(importsOf);

  it('finds the gate modules (non-vacuous scan)', () => {
    expect(files.length).toBeGreaterThanOrEqual(7);
    expect(specifiers.length).toBeGreaterThan(0);
  });

  it('imports no reasoning/learning engine package (NAL, logics, MeTTa, loop, LM, …)', () => {
    const offenders = specifiers.filter((s) => !s.startsWith('.') && !s.startsWith('@senars/'));
    expect(offenders).toEqual([]);
    const packages = specifiers
      .filter((s) => s.startsWith('@senars/'))
      .map((s) => s.split('/')[1]!);
    for (const pkg of packages) expect(ALLOWED_PACKAGES.has(pkg)).toBe(true);
  });

  it('dependency surface is exactly the honest set actually imported', () => {
    const packages = new Set(
      specifiers.filter((s) => s.startsWith('@senars/')).map((s) => s.split('/')[1]!)
    );
    expect([...packages].sort()).toEqual(['budget', 'errors', 'kernel', 'nl', 'schemas', 'terms', 'util']);
  });
});
