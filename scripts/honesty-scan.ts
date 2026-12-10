#!/usr/bin/env tsx
/**
 * Honesty census gate (TODO16 A2) — see `scripts/lib/honesty.ts` for the
 * marker set and the reasoned allowlist. Registered once in
 * `scripts/lib/core/gates.ts` as a fast gate.
 */
import { scanHonesty, shippedSourceFiles } from './lib/honesty.ts';
import { ROOT } from './lib/core/root.ts';

const violations = scanHonesty(ROOT);
if (violations.length > 0) {
  console.error(`honesty:scan FAILED — ${violations.length} fabrication marker(s) in shipped sources:`);
  for (const v of violations.slice(0, 60)) console.error(`  [${v.marker}] ${v.file}:${v.line} ${v.text}`);
  if (violations.length > 60) console.error(`  …and ${violations.length - 60} more`);
  console.error('\nFix the surface, or disposition it with a reasoned allowlist entry in scripts/lib/honesty.ts.');
  process.exit(1);
}
console.log(`honesty:scan ok — ${shippedSourceFiles(ROOT).length} shipped files, no fabrication markers`);
