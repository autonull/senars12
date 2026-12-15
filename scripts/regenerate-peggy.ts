#!/usr/bin/env tsx
/**
 * Narsese parser generator — emits `packages/terms/src/peggy-generated.cjs`
 * from `packages/terms/src/narsese.peggy` using the pinned `peggy`
 * devDependency. The emitted banner names the pinned version, so a version
 * bump is a visible diff in the committed artifact. `--check` exits 1 on a
 * stale artifact (wired into the check gate group).
 *
 * Run: pnpm terms:peg:generate
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import peggy from 'peggy';
import { ROOT } from './lib/core/root.ts';

const GRAMMAR = join(ROOT, 'packages', 'terms', 'src', 'narsese.peggy');
const OUTPUT = join(ROOT, 'packages', 'terms', 'src', 'peggy-generated.cjs');
const OUT_REL = relative(ROOT, OUTPUT).split('\\').join('/');

/** Peggy's `source` output in the format the committed `.cjs` ships as. */
const render = (): string =>
  peggy.generate(readFileSync(GRAMMAR, 'utf8'), { output: 'source', format: 'commonjs' });

/** First byte-level divergence, for the stale-artifact message. */
function firstDifference(actual: string, expected: string): string {
  const got = actual.split('\n');
  const want = expected.split('\n');
  const at = got.findIndex((line, index) => line !== want[index]);
  return at === -1
    ? `line count ${got.length} != ${want.length}`
    : `line ${at + 1}: committed ${JSON.stringify(got[at])} != generated ${JSON.stringify(want[at])}`;
}

function main(): void {
  const rendered = render();

  if (process.argv.includes('--check')) {
    const current = existsSync(OUTPUT) ? readFileSync(OUTPUT, 'utf8') : null;
    if (current !== rendered) {
      console.error(
        `terms:peg:generate FAILED — ${OUT_REL} is stale; run \`pnpm terms:peg:generate\``
      );
      if (current !== null) console.error(`  first diff: ${firstDifference(current, rendered)}`);
      process.exit(1);
    }
    console.log(`terms:peg:generate: ${OUT_REL} fresh (${rendered.length} bytes)`);
    return;
  }

  writeFileSync(OUTPUT, rendered);
  console.log(`terms:peg:generate: ${OUT_REL} (${rendered.length} bytes)`);
}

main();
