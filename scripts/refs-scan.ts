#!/usr/bin/env tsx
/**
 * refs:scan (TODO17 §1.4) — permanent zero-reference gate: shipped modules
 * with no importer and no entrypoint/manifest/HTML/story root, uncited
 * scripts, stale flake-registry entries, and un-gated skip sites all fail.
 * Survivors stay only as reasoned allowlist entries in scripts/lib/refs-scan.ts.
 */
import { scanRefs } from './lib/refs-scan.ts';
import { ROOT } from './lib/core/root.ts';

const result = scanRefs(ROOT);
console.log(
  `refs:scan ok — ${result.counts.shipped} shipped modules from ${result.counts.importers} importer files, ` +
    `${result.counts.allowlisted} allowlisted zero-ref survivor(s), ${result.counts.scripts} scripts cited, ` +
    `${result.counts.skipSites} env-gated skip site(s)`
);
if (result.violations.length > 0) {
  console.error(`refs:scan FAILED (${result.violations.length}):`);
  for (const v of result.violations.slice(0, 60)) console.error(`  ${v}`);
  process.exit(1);
}
