/**
 * The gate list — one place, so a gate added in CI without a local entry point
 * cannot be the only place it runs.
 *
 * Consolidated from 45+ individual gates to ~8 + preservation.
 * Types/generation subsume many individual checks.
 */
export interface Gate {
  /** `pnpm` script name, or a synthetic name for a gate with no script of its own. */
  readonly name: string;
  /** argv to run from the repository root. */
  readonly command: readonly string[];
  readonly tier: 'gate' | 'slow';
  /** Include in the default (fast, tests-first) `pnpm verify` lane. */
  readonly fast?: boolean;
}

const script = (name: string, tier: Gate['tier'] = 'gate', fast = false): Gate => ({
  name,
  command: ['pnpm', 'run', name],
  tier,
  fast,
});

export const GATES: readonly Gate[] = [
  // Consolidated gate groups (~8 + preservation)
  script('ui-build', 'gate', true), // Studio client bundle compiles (P4: Studio build in CI lane)
  script('gate:check'), // typecheck, lint, grammars, deps
  script('gate:architecture'), // import:boundary, one:oracle, core:no-lm, memory:ports, attention, proposal, dispatch, rules, control-budgets, replay, resource, cycle, fallback, cycle-path, induction, model-matrix
  script('gate:terms'), // terms:canonical, answer:no-fabrication, relevance:measured, terms:no-bool-task, narsese:literals
  script('gate:exports', 'gate', true), // exports:audit, exports:check, exports:barrels
  script('gate:e2e'), // e2e:pipeline, persistence:replay, derivation:verifiable, reward:policy-only, derivation:clean, egress:invariant
  script('gate:schema'), // schema:drift, generated:artifacts, docs:drift
  // (test:unit/determinism/hermetic/load-sensitive run as TEST_TIERS below —
  // tests are the default verify lane; the `tests` GATE_GROUP remains for
  // the manual `pnpm gate:tests` command.)
  script('gate:capability', 'gate', true), // capability:gate (preservation)
  script('honesty:scan', 'gate', true), // shipped-src fabrication-marker census (TODO16 A2)
  script('refs:scan', 'gate', true), // zero-ref modules + script reachability + flake registry + skip audit (TODO17 §1.4)
  script('scenario:reconcile', 'gate', true), // program ↔ journey ↔ spawned-test reconciliation (TODO17 §1.1/P6)
  // Phase 3: individual gate jobs
  script('gate:obligations-battery'),
  script('gate:totality-liveness'),
  script('gate:schema-drift'),
  script('gate:cross-engine-agreement'),
  script('gate:format-round-trip'),
  script('gate:import-boundary'),
  script('gate:capability-preservation'),
];

/** The gate names a `pnpm` script in the root manifest is missing. */
export const missingGateScripts = (scripts: Record<string, string>): string[] =>
  GATES.filter((gate) => !(gate.name in scripts)).map((gate) => gate.name);

/**
 * Gates deliberately suspended while the tree is under major construction.
 * Empty — all gates are now consolidated and active.
 */
export const SUSPENDED_GATES: readonly string[] = [];

/** The gates `pnpm gates` actually runs — every declared gate minus the suspended ones. */
export const ACTIVE_GATES: readonly Gate[] = GATES.filter(
  (gate) => !SUSPENDED_GATES.includes(gate.name)
);

/**
 * Consolidated gate groups (TODO16 §1.5/P1) — moved here from
 * `scripts/gates-consolidated.ts` so the registry is the single
 * declaration: consolidated groups, `pnpm verify`, CI steps, and
 * integrity composition all derive from this file.
 */
export interface GateGroup {
  readonly name: string;
  readonly scripts: readonly string[];
  readonly description: string;
}

export const GATE_GROUPS: readonly GateGroup[] = [
  {
    name: 'check',
    scripts: [
      'ui-build',
      'typecheck',
      'lint',
      'aliases:probe',
      'vitest-configs:check',
      'config:generate:check',
      'docs:architecture:check',
      'readme:check',
      'generate:visual-cells:check',
      'gate:audit:check',
      'capability:inventory:check',
      'docs:api:check',
      'terms:peg:generate:check',
      'env:grammar',
      'primitives:grammar',
      'schema:grammar',
      'deps:gate',
      'deps:direction',
      'refs:scan',
      'scenario:reconcile',
    ],
    description: 'Static analysis: types, lint, alias probe, grammars, dependencies',
  },
  {
    name: 'architecture',
    scripts: [
      'import:boundary',
      'one:oracle',
      'core:no-lm',
      'core:no-cognitive',
      'memory:ports',
      'attention:write-surface',
      'proposal:protocol',
      'dispatch:no-wildcard',
      'rules:loaded-data',
      'control-budgets',
      'replay:proposal',
      'resource:policy',
      'cycle:no-provider',
      'rule:has-fallback',
      'gates:one-cycle-path',
      'induction:inventory',
      'config:model-matrix',
    ],
    description: 'Core architecture invariants',
  },
  {
    name: 'terms',
    scripts: [
      'terms:canonical',
      'answer:no-fabrication',
      'relevance:measured',
      'terms:no-bool-task',
      'narsese:literals',
    ],
    description: 'Term system invariants',
  },
  {
    name: 'exports',
    scripts: ['exports:audit', 'exports:check', 'exports:barrels'],
    description: 'Export/barrel audits',
  },
  {
    name: 'e2e',
    scripts: [
      'e2e:pipeline',
      'persistence:replay',
      'derivation:verifiable',
      'reward:policy-only',
      'derivation:clean',
      'egress:invariant',
    ],
    description: 'End-to-end integration milestones',
  },
  {
    name: 'schema',
    scripts: ['schema:drift', 'generated:artifacts', 'docs:drift'],
    description: 'Schema drift and generated artifacts',
  },
  {
    name: 'tests',
    scripts: ['test:unit', 'test:determinism', 'test:hermetic', 'test:load-sensitive'],
    description: 'Test suites (unit, determinism, hermetic, load-sensitive)',
  },
  {
    name: 'capability',
    scripts: ['capability:gate'],
    description: 'Capability preservation gate',
  },
];

/**
 * Test tiers `pnpm verify` runs (TODO16 §1.5/R19, amended session 5):
 * tests are the default lane — running the tests is the correctness
 * evidence; gates are the fuller static lane (`pnpm verify:full` =
 * gates + tiers + benches). Entries are argv from repo root.
 * `bench` tiers are performance evidence, not correctness gates, and
 * run only in the full lane. `exclusive` tiers run alone, serially:
 * load/timing-sensitive or heavyweight (real-LM child processes) lanes
 * whose results would flake under parallel contention.
 */
export interface TestTier {
  readonly name: string;
  readonly command: readonly string[];
  /** Performance evidence — full lane only. */
  readonly bench?: boolean;
  /** Full lane only (heavy/special-evidence tiers: e2e lifecycle, demo browsers, load-sensitive parity, ui typecheck). */
  readonly full?: boolean;
  /** Run alone, never concurrently with other steps. */
  readonly exclusive?: boolean;
}

const pnpmRun = (script: string): readonly string[] => ['pnpm', 'run', script];
const vitestRun = (...dirs: string[]): readonly string[] => [
  'pnpm',
  'exec',
  'vitest',
  'run',
  ...dirs,
];

export const TEST_TIERS: readonly TestTier[] = [
  { name: 'unit', command: pnpmRun('test:unit') },
  { name: 'determinism', command: pnpmRun('test:determinism'), exclusive: true },
  { name: 'hermetic', command: pnpmRun('test:hermetic'), exclusive: true },
  { name: 'load-sensitive', command: pnpmRun('test:load-sensitive'), exclusive: true, full: true },
  { name: 'contracts', command: pnpmRun('test:contracts') },
  { name: 'integration', command: pnpmRun('test:integration') },
  { name: 'e2e', command: pnpmRun('test:e2e'), exclusive: true, full: true },
  { name: 'cognitive', command: pnpmRun('test:cognitive') },
  { name: 'conversational', command: pnpmRun('test:conversational') },
  { name: 'demo', command: pnpmRun('test:demo'), exclusive: true, full: true },
  { name: 'nar-e2e', command: vitestRun('--config', 'vitest.nar-e2e.config.ts') },
  { name: 'obligations', command: vitestRun('--config', 'vitest.obligations.config.ts') },
  { name: 'kernel', command: vitestRun('--config', 'vitest.kernel.config.ts') },
  { name: 'examples', command: pnpmRun('examples:check') },
  { name: 'ui-typecheck', command: ['pnpm', '--dir', 'ui', 'typecheck'], full: true },
  { name: 'complexity', command: pnpmRun('complexity:budget') },
  { name: 'integrity', command: pnpmRun('integrity') },
  {
    name: 'bench:rule-dispatch',
    command: ['pnpm', 'exec', 'tsx', '--tsconfig', 'tsconfig.root.json', 'benchmarks/rule-dispatch.ts'],
    bench: true,
  },
  // Worker-capped: the nar module graph is the heaviest tier; uncapped
  // threads OOM-kill on memory-contended machines (observed session 5).
  { name: 'nar', command: vitestRun('--config', 'vitest.nar.config.ts', '--maxWorkers=2'), exclusive: true },
  { name: 'observe', command: vitestRun('--config', 'vitest.observe.config.ts') },
  { name: 'suites', command: vitestRun('--config', 'vitest.suites.config.ts') },
  // TODO21 area D: duplicate live legs (battery live subset, model-benchmark
  // frozen items) shed from the fast lane — full lane only, where they run
  // exclusively (live LM generation is load-sensitive, N2 class). The
  // same programs run at full length via `battery:realistic` /
  // `model:benchmark` evidence lanes; coverage is not dropped, it moves.
  {
    name: 'suites-live',
    command: vitestRun('--config', 'vitest.suites-live.config.ts'),
    exclusive: true,
    full: true,
  },
  { name: 'mcp', command: pnpmRun('mcptest') },
  // Clean-env tarball journey + manifest-enumerated smokes (TODO16 U5/U6):
  // full-lane evidence — needs staged tarballs and a plain-node runtime.
  { name: 'user-journey', command: pnpmRun('user:journey'), full: true, exclusive: true },
  { name: 'bench:system-one', command: pnpmRun('bench:system-one'), bench: true, exclusive: true },
  {
    name: 'arcade',
    command: ['pnpm', 'run', 'arcade', '--', '--games', 'snake,tictactoe', '--arms', 'heuristic,random', '--episodes', '2'],
    bench: true,
  },
];

/**
 * Vitest tier manifest (TODO16 §1.1/P1) — the single declaration the
 * per-tier vitest configs are generated from (`pnpm vitest-configs:generate`,
 * freshness enforced by `pnpm vitest-configs:check` in the check gate group).
 * The base config (`vitest.config.ts`) holds shared settings; each tier
 * overlay supplies only its include roots and deltas. A tier joins by
 * appearing here.
 */
export interface VitestTier {
  readonly name: string;
  readonly include: readonly string[];
  readonly pool?: string;
  readonly isolate?: boolean;
  readonly env?: Readonly<Record<string, string>>;
}

export const VITEST_TIERS: readonly VitestTier[] = [
  { name: 'contracts', include: ['tests/contracts/**/*.test.ts'] },
  { name: 'integration', include: ['tests/integration/**/*.test.ts'] },
  { name: 'unit', include: ['tests/unit/**/*.test.ts'] },
  { name: 'e2e', include: ['tests/e2e/**/*.test.ts'], pool: 'forks', isolate: true },
  {
    name: 'cognitive',
    include: ['tests/cognitive/**/*.test.ts'],
  },
  { name: 'demo', include: ['tests/demo/**/*.test.ts'] },
  { name: 'nar-e2e', include: ['tests/nar/e2e/**/*.test.ts'] },
  { name: 'obligations', include: ['tests/obligations/**/*.test.ts'] },
  { name: 'kernel', include: ['tests/kernel/**/*.test.ts'] },
  // ADR 0011: the deleted workflows' NAR lanes, now local. Full top-level
  // NAR suites included (R20 closed 2026-12-09: stale-layout conformance
  // files ported); nar-e2e stays its own tier via generator excludes.
  {
    name: 'nar',
    include: [
      'tests/nar/*.test.ts',
      'tests/nar/bag/**/*.test.ts',
      'tests/nar/focus-game-reflex/**/*.test.ts',
      'tests/nar/integration/**/*.test.ts',
      'tests/nar/property/**/*.test.ts',
      'tests/nar/rl/**/*.test.ts',
      'tests/nar/unit/**/*.test.ts',
    ],
  },
  { name: 'observe', include: ['tests/observe/**/*.test.ts', 'observe/tests/**/*.test.ts'] },
  // Pre-tier topic suites (R22 audit 2026-12-09): dirs that ran nowhere in
  // verify until tiered here. Demos/D1 deleted-with-mapping (retired APIs;
  // scenario covered by gated hello-world + nar-e2e pipeline).
  {
    name: 'suites',
    include: [
      'tests/admit/**/*.test.ts',
      'tests/benchmark/**/*.test.ts',
      'tests/cli/**/*.test.ts',
      'tests/config/**/*.test.ts',
      'tests/faculties/**/*.test.ts',
      'tests/schemas-genome.test.ts',
      'tests/gates/gates-boundary.test.ts',
      'tests/generated/**/*.test.ts',
      'tests/io/**/*.test.ts',
      'tests/logic/**/*.test.ts',
      'tests/logics/**/*.test.ts',
      'tests/loop/**/*.test.ts',
      'tests/package-exports.test.ts',
    ],
  },
  // TODO21 area D: live legs split out of the suites tier above (see
  // TEST_TIERS suites-live). The generator excludes this glob from every
  // other tier config, so the fast `suites` tier never re-collects them.
  { name: 'suites-live', include: ['tests/suites-live/**/*.test.ts'] },
];
