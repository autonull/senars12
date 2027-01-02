#!/usr/bin/env tsx
/**
 * Generate the UI capability product map from capability-manifest.json and
 * docs/capability-inventory.json plus the explicit wiring/status rules below.
 * Usage: tsx --tsconfig tsconfig.root.json scripts/capability-map.ts [--check]
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { SLASH_COMMAND_PARITY } from '../ui/src/client/core/slash-parity';

const ROOT = process.cwd();
const MANIFEST = join(ROOT, 'capability-manifest.json');
const INVENTORY = join(ROOT, 'docs/capability-inventory.json');
const OUTPUT = join(ROOT, 'ui/src/client/core/capability-map.generated.ts');

type CapabilityStatus = 'UI-wired' | 'protocol-ready' | 'CLI-only' | 'missing probe';
const STATUSES: readonly CapabilityStatus[] = ['UI-wired', 'protocol-ready', 'CLI-only', 'missing probe'];

interface ManifestTest {
  path: string;
  suite: string;
  case: string;
  verifies: string;
}
interface ManifestEntry {
  id: string;
  name: string;
  category: string;
  owner: string;
  behavior: string;
  tests: ManifestTest[];
  sources: string[];
  dependsOn: string[];
  active: boolean;
  proof: string[];
}
interface Inventory {
  faculties: string[];
  oracleOperations: string[];
}
interface InventoryManifest {
  capabilities: ManifestEntry[];
}
interface SlashParity {
  command: string;
  usage: string;
  description: string;
  status: CapabilityStatus;
  uiCommand?: string;
  surface?: string;
  reason?: string;
}

const ARCADE_WIRED_GAMES = new Set<string>([
  'game.snake',
  'game.tetris',
  'game.2048',
  'game.tictactoe',
  'game.gridworld',
  'game.bandit',
  'game.catch',
  'game.arithmetic',
  'game.rps',
  'game.reasoning:conversation',
  'game.reasoning:tool-use',
  'game.reasoning:research',
  'game.conversation',
  'game.metagame',
]);
const UI_WIRED_IDS = new Set<string>([
  'faculty.governance',
  'faculty.inference',
  'oracle.lm.generateText',
  'oracle.lm.stream',
  'oracle.engine.z3',
  'oracle.engine.clingo',
  'oracle.engine.minisat',
  'oracle.engine.tau-prolog',
  'oracle.engine.metta',
  'oracle.engine.custom',
]);
const CLI_ONLY_PREFIXES: readonly string[] = [];
const CLI_ONLY_IDS = new Set<string>([
  'analyzer.constants',
  'transport.cli',
  'transport.irc',
  'transport.mcp',
  'transport.stdio',
]);
const MISSING_PROBE_IDS = new Set<string>();

const unique = <T>(items: readonly T[]): T[] => [...new Set(items)];

const statusFor = (entry: ManifestEntry): { status: CapabilityStatus; reason?: string } => {
  if (MISSING_PROBE_IDS.has(entry.id)) {
    return { status: 'missing probe', reason: 'No runtime adapter or probe is declared for this capability.' };
  }
  if (entry.id.startsWith('self-mod.')) {
    return { status: 'UI-wired', reason: 'Self inspector surfaces gated proposals with shadow-CI status; writes stay behind learning/selfmod gates.' };
  }
  if (entry.id === 'mining.schema-induction') {
    return { status: 'UI-wired', reason: 'Learning inspector reads induced schemas and mining candidates from the live runtime.' };
  }
  if (entry.id === 'analyzer.constants') {
    return { status: 'CLI-only', reason: 'Shared analyzer helper module; no standalone report.' };
  }
  if (entry.id.startsWith('analyzer.')) {
    return { status: 'UI-wired', reason: 'Analysis inspector reads analyzer snapshots (capabilities, quality, performance, patterns, resources, issues) from the live runtime.' };
  }
  if (entry.id.startsWith('rl.')) {
    return { status: 'UI-wired', reason: 'RL inspector lists baseline algorithm configs read-only; execution stays in CLI/arena.' };
  }
  if (entry.id.startsWith('focus.')) {
    return { status: 'UI-wired', reason: 'Focus inspector reads the live focus bag and attached games; unattached scheduler/tree/meta-focus/nal-ab/schema-store report explicit availability.' };
  }
  if (entry.id.startsWith('nl.')) {
    return { status: 'UI-wired', reason: 'NL inspector lists pipeline components and live formalizer/LM availability read-only.' };
  }
  if (entry.id.startsWith('premise.')) {
    return { status: 'UI-wired', reason: 'Premise inspector lists primitive strategies, sources/scorers/filters and strategy module availability read-only.' };
  }
  if (entry.id.startsWith('schema.')) {
    return { status: 'UI-wired', reason: 'Schema catalog surface lists contract modules read-only.' };
  }
  if (entry.id === 'transport.http' || entry.id === 'transport.ws') {
    return { status: 'UI-wired', reason: 'Transport inspector reports the UI server HTTP/WebSocket channels read-only.' };
  }
  if (entry.id.startsWith('game.')) {
    return ARCADE_WIRED_GAMES.has(entry.id)
      ? { status: 'UI-wired', reason: 'Arcade workbench lists and runs this game deterministically over arcade.* protocol.' }
      : { status: 'CLI-only', reason: 'Not in the browser-safe arcade registry; requires a live NAR/system-one runtime.' };
  }
  if (entry.id === 'faculty.governance') {
    return { status: 'UI-wired', reason: 'Loop/decision inspector plus governance budget and delegation surfaces inspect state read-only; writes stay behind gates.' };
  }
  if (UI_WIRED_IDS.has(entry.id) || entry.id.startsWith('memory.')) {
    if (entry.id.startsWith('memory.')) {
      return { status: 'UI-wired', reason: 'Knowledge memory/context surfaces read this capability.' };
    }
    if (entry.id.startsWith('oracle.engine.')) {
      return { status: 'UI-wired', reason: 'Oracle inspector probes/runs this engine; logic workbench uses deterministic paths.' };
    }
    if (entry.id.startsWith('oracle.lm.')) {
      return { status: 'UI-wired', reason: 'Composer/provider health reads this LM capability.' };
    }
    return { status: 'UI-wired' };
  }
  if (entry.id.startsWith('oracle.')) {
    return { status: 'UI-wired', reason: 'Listed read-only in oracle inspector operation catalog; execution only for runnable engine operations.' };
  }
  if (CLI_ONLY_IDS.has(entry.id) || CLI_ONLY_PREFIXES.some((prefix) => entry.id.startsWith(prefix))) {
    return { status: 'CLI-only', reason: 'CLI-only; no Workspace protocol or surface yet.' };
  }
  if (entry.id.startsWith('faculty.')) {
    return { status: 'UI-wired', reason: 'Faculty catalog surface lists specs, oracle operations, fallback and enabled state read-only.' };
  }
  return { status: 'protocol-ready', reason: 'Protocol/service seam exists; dedicated Workspace surface not wired yet.' };
};

const availabilityFor = (status: CapabilityStatus, reason?: string) => ({
  available: status === 'UI-wired' || status === 'protocol-ready',
  ...(reason ? { reason } : {}),
});

const manifest = JSON.parse(readFileSync(MANIFEST, 'utf8')) as InventoryManifest;
const inventory = JSON.parse(readFileSync(INVENTORY, 'utf8')) as Inventory;

const entries = manifest.capabilities
  .map((entry) => {
    const { status, reason } = statusFor(entry);
    return {
      id: entry.id,
      name: entry.name,
      category: entry.category,
      owner: entry.owner,
      behavior: entry.behavior,
      status,
      availability: availabilityFor(status, reason),
      dependsOn: entry.dependsOn,
      tests: unique(entry.tests.map((test) => test.path)).sort(),
      sources: unique(entry.sources).sort(),
    };
  })
  .sort((a, b) => a.id.localeCompare(b.id));

const byId = new Map(entries.map((entry) => [entry.id, entry]));

const faculties = inventory.faculties.map((name) => {
  const id = `faculty.${name}`;
  const entry = byId.get(id);
  const status = entry?.status ?? 'missing probe';
  const reason = entry?.availability.reason ?? 'Capability manifest has no entry for this faculty.';
  return {
    id,
    name,
    category: entry?.category ?? 'unknown',
    status,
    availability: availabilityFor(status, status === 'missing probe' ? reason : entry?.availability.reason),
    oracleOperations: (entry?.dependsOn ?? []).filter((dep) => dep.startsWith('oracle.')).map((dep) => dep.slice('oracle.'.length)),
    tests: entry?.tests ?? [],
    sources: entry?.sources ?? [],
  };
});

const oracleOperations = inventory.oracleOperations.map((operation) => {
  const capabilityId = `oracle.${operation}`;
  const entry = byId.get(capabilityId);
  const status = entry?.status ?? 'missing probe';
  return {
    id: operation,
    capabilityId,
    status,
    availability:
      entry?.availability ??
      availabilityFor('missing probe', 'Capability manifest has no entry for this oracle operation.'),
    usedBy: entries.filter((item) => item.dependsOn.includes(capabilityId)).map((item) => item.id),
    tests: entry?.tests ?? [],
    sources: entry?.sources ?? [],
  };
});

const slashCommands = (SLASH_COMMAND_PARITY as readonly SlashParity[]).map((entry) => ({
  command: entry.command,
  usage: entry.usage,
  description: entry.description,
  status: entry.status,
  availability: {
    available: entry.status === 'UI-wired',
    ...(entry.status === 'UI-wired'
      ? {}
      : { reason: entry.reason ?? (entry.status === 'protocol-ready' ? 'Protocol exists; slash dispatch is not wired.' : 'CLI-only.') }),
  },
  ...(entry.uiCommand ? { uiCommand: entry.uiCommand } : {}),
  ...(entry.surface ? { surface: entry.surface } : {}),
  ...(entry.reason ? { reason: entry.reason } : {}),
}));

const summary = Object.fromEntries(
  STATUSES.map((status) => [status, entries.filter((entry) => entry.status === status).length])
) as Record<CapabilityStatus, number>;

const map = {
  generatedBy: 'scripts/capability-map.ts — DO NOT EDIT (regenerate: pnpm capability:map)',
  summary,
  categories: unique(entries.map((entry) => entry.category)).sort(),
  entries,
  faculties,
  oracleOperations,
  slashCommands,
};

const rendered = `// GENERATED by scripts/capability-map.ts — DO NOT EDIT (regenerate: pnpm capability:map)\nimport type { CapabilityMap } from './capability-map-types';\nexport const CAPABILITY_MAP: CapabilityMap = ${JSON.stringify(map, null, 2)};\n`;

if (process.argv.includes('--check')) {
  const current = readFileSync(OUTPUT, 'utf8');
  if (current !== rendered) {
    console.error(`capability-map FAILED — ${OUTPUT} is stale; run \`pnpm capability:map\``);
    process.exit(1);
  }
  console.log('capability-map ok — generated map fresh');
  process.exit(0);
}

writeFileSync(OUTPUT, rendered);
console.log(
  `wrote ${OUTPUT}: ${entries.length} entries, ${faculties.length} faculties, ${oracleOperations.length} oracle ops, ${slashCommands.length} slash commands`
);
