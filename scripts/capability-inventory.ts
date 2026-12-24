#!/usr/bin/env tsx
/**
 * Capability inventory (TODO15 §0.1 S0.1) — the census every deletion must
 * answer to. Enumerates exported symbols, faculty specs, oracle operations,
 * slash commands, gate/bench/demo scripts, singleton exports, zero-reference
 * modules, and kernel outward imports. Disposition mapping (survive / merge /
 * repurpose / grow + phase) lives in TODO15.plan.md §0.1; this script is the
 * mechanical half — it cannot be argued with, only regenerated.
 *
 * The persisted artifact is `docs/capability-inventory.json` (committed,
 * regenerated deterministically): it outlives TODO15.plan.md and is the
 * durable census other work checks deletions against.
 *
 * Usage: tsx scripts/capability-inventory.ts [--json | --out <path> | --check]
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const tsFiles = (dir: string): string[] =>
  existsSync(dir)
    ? readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
        e.isDirectory()
          ? tsFiles(join(dir, e.name))
          : e.name.endsWith('.ts') && !e.name.endsWith('.d.ts')
            ? [join(dir, e.name)]
            : []
      )
    : [];

const quotedList = (source: string, anchor: string): string[] => {
  const start = source.indexOf(anchor);
  if (start < 0) return [];
  const block = source.slice(start, source.indexOf(']', start));
  return [...block.matchAll(/'([^']+)'/g)].map((m) => m[1]!);
};

const srcFiles = ['src', 'packages/errors/src', 'packages/util/src', 'packages/terms/src', 'packages/kernel/src', 'packages/schemas/src', 'packages/types/src', 'packages/budget/src', 'packages/events/src', 'packages/config/src', 'packages/generated/src', 'packages/bag/src', 'packages/memory/src', 'packages/strategies/src', 'packages/rules/src', 'packages/log/src', 'packages/autonomy/src', 'packages/engine/src', 'packages/state/src', 'packages/task/src', 'packages/codec/src', 'packages/ports/src', 'packages/reason/src', 'packages/query/src', 'packages/drives/src', 'packages/economy/src', 'packages/motor/src', 'packages/protocol/src', 'packages/verification/src', 'packages/self/src', 'packages/commands/src', 'packages/dialogue/src', 'packages/rlfp/src', 'packages/io/src', 'packages/metrics/src', 'packages/decision/src', 'packages/stream/src', 'packages/imagination/src', 'packages/capability/src', 'packages/feedback/src', 'packages/learning/src', 'packages/mining/src', 'packages/logic/src', 'packages/otel/src', 'packages/proposal/src', 'packages/governance/src', 'packages/admit/src', 'packages/faculties/src', 'packages/loop/src', 'packages/cli/src', 'packages/eval/src', 'packages/cortex/src', 'packages/focus/src', 'packages/reflex/src', 'packages/worlds/src', 'packages/surface/src', 'packages/nl/src', 'packages/logics/src', 'packages/game/src', 'packages/metta/src', 'packages/cognitive/src', 'packages/oracles/src', 'packages/tools/src', 'packages/rl/src', 'packages/agent/src', 'packages/resources/src', 'packages/cooperation/src', 'packages/nar/src', 'packages/lm/src', 'packages/bin/src'].flatMap(tsFiles);
const texts = new Map(srcFiles.map((f) => [f, readFileSync(f, 'utf8')]));
const allText = [...texts.values()].join('\n');

const exportsOf = (source: string): string[] =>
  [...source.matchAll(/^export\s+(?:declare\s+)?(?:const|function|class|interface|type|enum)\s+(\w+)/gm)].map((m) => m[1]!);

const zeroReference = srcFiles
  .filter((f) => !f.endsWith('index.ts'))
  .filter((f) => {
    const stem = f.split('/').at(-1)!.replace(/\.ts$/, '');
    return ![...texts.entries()].some(([other, text]) => other !== f && text.includes(`/${stem}`));
  });

const singletons = srcFiles.flatMap((f) =>
  texts.get(f)!.split('\n').flatMap((line, i) =>
    /^export const \w+ = new \w+/.test(line.trim())
      ? [`${f}:${i + 1} ${line.trim()}`]
      : []
  )
);

const kernelImports = tsFiles('packages/kernel/src').flatMap((f) =>
  texts
    .get(f)!
    .split('\n')
    .filter((line) => /^\s*(import|export|\})/.test(line))
    .flatMap((line) => [...line.matchAll(/from\s+['"]([^'"]+)['"]/g)].map((m) => m[1]!))
    .filter((s) => !s.startsWith('.') || (!s.startsWith('../kernel') && s.startsWith('../')))
    .map((s) => `${f} -> ${s}`)
);

const inventory = {
  generatedBy: 'scripts/capability-inventory.ts — DO NOT EDIT (regenerate: pnpm capability:inventory --out docs/capability-inventory.json)',
  sourceFiles: srcFiles.length,
  exportedSymbols: srcFiles.reduce((n, f) => n + exportsOf(texts.get(f)!).length, 0),
  faculties: quotedList(texts.get('packages/faculties/src/specs.ts') ?? '', 'export const FACULTIES'),
  oracleOperations: quotedList(texts.get('packages/oracles/src/oracle-types.ts') ?? '', 'export const ORACLE_OPERATIONS'),
  slashCommands: [...new Set([...allText.matchAll(/name:\s*'(\/\w[\w-]*)'/g)].map((m) => m[1]!))].sort(),
  scripts: readdirSync('scripts').filter((f) => f.endsWith('.ts')).sort(),
  zeroReferenceModules: [...zeroReference].sort(),
  singletonExports: [...singletons].sort(),
  kernelOutwardImports: [...kernelImports].sort(),
};

/** `--check` exits 1 on a stale artifact (wired into the check gate group). */
if (process.argv.includes('--check')) {
  const target = 'docs/capability-inventory.json';
  const rendered = JSON.stringify(inventory, null, 2) + '\n';
  if (!existsSync(target) || readFileSync(target, 'utf8') !== rendered) {
    console.error(
      `capability-inventory FAILED — ${target} is stale; run \`pnpm capability:inventory -- --out ${target}\``
    );
    process.exit(1);
  }
  console.log(`capability-inventory ok — ${target} fresh`);
  process.exit(0);
}
const outIdx = process.argv.indexOf('--out');
if (outIdx >= 0) {
  const outPath = process.argv[outIdx + 1];
  if (!outPath) throw new Error('--out requires a path argument');
  writeFileSync(outPath, JSON.stringify(inventory, null, 2) + '\n');
  console.log(
    `wrote ${outPath}: ${inventory.sourceFiles} source files, ${inventory.exportedSymbols} exported symbols, ${inventory.faculties.length} faculties, ${inventory.oracleOperations.length} oracle ops, ${inventory.kernelOutwardImports.length} kernel outward edges`
  );
} else if (process.argv.includes('--json')) {
  console.log(JSON.stringify(inventory, null, 2));
} else {
  const { faculties, oracleOperations, slashCommands, scripts, ...rest } = inventory;
  console.log(JSON.stringify({ ...rest, faculties: faculties.length, oracleOperations: oracleOperations.length, slashCommands: [...new Set(slashCommands)].length, scripts: scripts.length }, null, 2));
  console.log(`faculties: ${faculties.join(' ')}`);
  console.log(`oracle ops: ${oracleOperations.length}; slash commands: ${[...new Set(slashCommands)].join(' ')}`);
}
