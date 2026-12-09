/**
 * Publishable-set declaration (TODO16 §1.1/P2) — the one list every
 * publish consumer derives from: `exports:check` coverage, the ADR 0010
 * emit/stage set, and the P2 scratch-consumer matrix.
 *
 * The set is the dependency closure of the declared roots: a package
 * whose `@senars/*` dependencies are private cannot be published, so
 * membership is closed under dependencies (computed 2026-12-09: 19 roots
 * → 79 packages). A package joins by appearing here (and dropping
 * `private`), never by editing consumers. `@senars/bin` joined when the
 * scratch bin-lifecycle proof (TODO16 P10) needed its import closure
 * staged: cli/health/imagination + bin itself (79 → 83). The root
 * `senars` facade joined the set for the registry `npx senars` shape
 * (TODO16 P10, 83 → 84; its bin shim delegates to `@senars/bin`).
 */
export interface PublishablePackage {
  /** Directory relative to the repository root. */
  readonly dir: string;
  /** npm package name. */
  readonly name: string;
}

const pkg = (dir: string, name: string): PublishablePackage => ({ dir, name });

export const PUBLISHABLE_PACKAGES: readonly PublishablePackage[] = [
  pkg('packages/admit', '@senars/admit'),
  pkg('packages/budget', '@senars/budget'),
  pkg('packages/config', '@senars/config'),
  pkg('packages/errors', '@senars/errors'),
  pkg('packages/events', '@senars/events'),
  pkg('packages/generated', '@senars/generated'),
  pkg('packages/genome', '@senars/genome'),
  pkg('packages/kernel', '@senars/kernel'),
  pkg('packages/mining', '@senars/mining'),
  pkg('packages/schemas', '@senars/schemas'),
  pkg('packages/surface', '@senars/surface'),
  pkg('packages/terms', '@senars/terms'),
  pkg('packages/types', '@senars/types'),
  pkg('packages/ui-components', '@senars/ui-components'),
  pkg('packages/ui-server', '@senars/ui-server'),
  pkg('packages/ui-webllm', '@senars/ui-webllm'),
  pkg('packages/util', '@senars/util'),
  pkg('packages/worlds', '@senars/worlds'),
  pkg('ui', '@senars/ui'),
  pkg('packages/autonomy', '@senars/autonomy'),
  pkg('packages/bag', '@senars/bag'),
  pkg('packages/drives', '@senars/drives'),
  pkg('packages/focus', '@senars/focus'),
  pkg('packages/game', '@senars/game'),
  pkg('packages/governance', '@senars/governance'),
  pkg('packages/learning', '@senars/learning'),
  pkg('packages/log', '@senars/log'),
  pkg('packages/logic', '@senars/logic'),
  pkg('packages/memory', '@senars/memory'),
  pkg('packages/metrics', '@senars/metrics'),
  pkg('packages/otel', '@senars/otel'),
  pkg('packages/ports', '@senars/ports'),
  pkg('packages/proposal', '@senars/proposal'),
  pkg('packages/query', '@senars/query'),
  pkg('packages/reason', '@senars/reason'),
  pkg('packages/reflex', '@senars/reflex'),
  pkg('packages/rlfp', '@senars/rlfp'),
  pkg('packages/rules', '@senars/rules'),
  pkg('packages/strategies', '@senars/strategies'),
  pkg('packages/stream', '@senars/stream'),
  pkg('packages/telemetry', '@senars/telemetry'),
  pkg('ui-contract', '@senars/ui-contract'),
  pkg('packages/verification', '@senars/verification'),
  pkg('packages/capability', '@senars/capability'),
  pkg('packages/codec', '@senars/codec'),
  pkg('packages/cognitive', '@senars/cognitive'),
  pkg('packages/commands', '@senars/commands'),
  pkg('packages/decision', '@senars/decision'),
  pkg('packages/dialogue', '@senars/dialogue'),
  pkg('packages/economy', '@senars/economy'),
  pkg('packages/engine', '@senars/engine'),
  pkg('packages/eval', '@senars/eval'),
  pkg('packages/facade', '@senars/facade'),
  pkg('packages/faculties', '@senars/faculties'),
  pkg('packages/feedback', '@senars/feedback'),
  pkg('packages/io', '@senars/io'),
  pkg('packages/lm', '@senars/lm'),
  pkg('packages/logics', '@senars/logics'),
  pkg('packages/loop', '@senars/loop'),
  pkg('packages/motor', '@senars/motor'),
  pkg('packages/nl', '@senars/nl'),
  pkg('observe', '@senars/observe'),
  pkg('packages/profiles', '@senars/profiles'),
  pkg('packages/rl', '@senars/rl'),
  pkg('packages/self', '@senars/self'),
  pkg('packages/state', '@senars/state'),
  pkg('packages/task', '@senars/task'),
  pkg('packages/tools', '@senars/tools'),
  pkg('packages/agent', '@senars/agent'),
  pkg('packages/bridge', '@senars/bridge'),
  pkg('packages/cortex', '@senars/cortex'),
  pkg('packages/meta', '@senars/meta'),
  pkg('packages/metta', '@senars/metta'),
  pkg('packages/nar', '@senars/nar'),
  pkg('packages/oracles', '@senars/oracles'),
  pkg('packages/protocol', '@senars/protocol'),
  pkg('packages/trace', '@senars/trace'),
  pkg('packages/cooperation', '@senars/cooperation'),
  pkg('packages/resources', '@senars/resources'),
  pkg('packages/cli', '@senars/cli'),
  pkg('packages/health', '@senars/health'),
  pkg('packages/imagination', '@senars/imagination'),
  pkg('packages/bin', '@senars/bin'),
  pkg('.', 'senars'),
];

/** Directories the export checker must cover (generated from the declaration). */
export const PUBLISHABLE_DIRS: readonly string[] = PUBLISHABLE_PACKAGES.map((p) => p.dir);
