import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Bench 40 — Surface Truth (TODO17b Phase C)
 * Grep-guard: no `undefined` rule exports; no zero-reader bot config fields;
 * the bot's CommandRegistry is populated at bind; README rule claims have
 * implementations.
 */

const ROOT = join(import.meta.dirname, '../..');

const walk = (dir: string): string[] => {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === 'dist') continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...walk(p));
    else if (p.endsWith('.ts')) out.push(p);
  }
  return out;
};

describe('Bench 40 — Surface Truth', () => {
  it('D18 — no `undefined` rule exports remain in the rule tree', () => {
    const offenders = walk(join(ROOT, 'packages/rules/src')).filter((f) =>
      readFileSync(f, 'utf-8').includes('= undefined as unknown as RuleFn')
    );
    expect(offenders).toEqual([]);
  });

  it('D21 — every bot config field has at least one reader in the tree', () => {
    const schemaSrc = readFileSync(join(ROOT, 'packages/config/src/schema.ts'), 'utf-8');
    const botSection =
      /export const botConfigSchema = z\.object\(\{([\s\S]*?)\n\}\);/.exec(schemaSrc)?.[1] ?? '';
    const fields = [...botSection.matchAll(/^ {2}(\w+): z/gm)].map((m) => m[1] as string);
    expect(fields.length).toBeGreaterThan(0);

    const allSrc = ['src', 'packages']
      .flatMap((d) => walk(join(ROOT, d)))
      .map((f) => readFileSync(f, 'utf-8'))
      .join('\n');
    for (const field of fields) {
      const reader = allSrc.includes(`bot.${field}`) || allSrc.includes(`bot?.${field}`);
      expect(reader, `bot.${field} has no reader`).toBe(true);
    }
  });

  it('D19 — the bot populates its CommandRegistry at bind time', () => {
    // The registry is built by the bot's command surface, so the whole
    // `packages/bin/src` tree is the surface under test — not one file.
    // Auth commands register from the io remote surface on the same bind path.
    const binSrc = walk(join(ROOT, 'packages/bin/src'))
      .map((f) => readFileSync(f, 'utf-8'))
      .join('\n');
    expect(binSrc.includes('new CommandRegistry()')).toBe(true);
    expect(binSrc.includes('registerRemoteCommands')).toBe(true);
    // Core commands are built via buildCommands() and registered
    expect(binSrc.includes('buildCommands')).toBe(true);
    expect(binSrc.includes('buildBotCommands')).toBe(true);
    const ioSrc = readFileSync(join(ROOT, 'packages/io/src/commands/remote.ts'), 'utf-8');
    expect(ioSrc.includes('createAuthCommands')).toBe(true);
  });

  it('D24 — README rule-matrix claims have implementations', async () => {
    const { NALRules, NALExtendedRules } = await import('@senars/rules');
    const rules = { ...NALRules, ...NALExtendedRules } as Record<string, unknown>;
    for (const claimed of [
      'modusPonens',
      'modusTollens',
      'disjunctiveSyllogism',
      'intersectionComposition',
      'unionComposition',
      'difference',
      'decompose',
      'conversion',
      'temporalDeduction',
      'predictiveImplication',
      'proceduralChaining',
      'variableDependency',
      'variableIntroduction',
    ]) {
      expect(typeof rules[claimed]).toBe('function');
    }
  });
});
