/**
 * Publishable-set declaration (TODO16 §1.1/P2) — the one list every
 * publish consumer derives from: `exports:check` coverage, the ADR 0010
 * emit set, and the P2 scratch-consumer matrix. A package joins by
 * appearing here (and dropping `private`), never by editing consumers.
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
];

/** Directories the export checker must cover (generated from the declaration). */
export const PUBLISHABLE_DIRS: readonly string[] = PUBLISHABLE_PACKAGES.map((p) => p.dir);
