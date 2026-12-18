#!/usr/bin/env node --experimental-strip-types

import { execSync } from 'child_process';

const ROOT = '/home/me/senars12';

// Build order based on dependency graph (leaves first)
const buildOrder = [
  // Level 0: No internal deps
  '@senars/types',
  '@senars/errors',
  '@senars/budget',
  '@senars/bag',
  '@senars/terms',
  '@senars/schemas',
  '@senars/alphabet',
  '@senars/async',
  '@senars/assert',
  '@senars/builder',
  '@senars/bandit',
  '@senars/bounded-map',
  '@senars/capability-risk',
  '@senars/circuit-breaker',
  '@senars/cli',
  '@senars/clock',
  '@senars/cognitive-schemas',
  '@senars/collections',
  '@senars/config-migrate',
  '@senars/diagnostics',
  '@senars/disposal',
  '@senars/divergence',
  '@senars/env-validate',
  '@senars/event-sink',
  '@senars/error-utils',
  '@senars/format',
  '@senars/fs',
  '@senars/guards',
  '@senars/hash',
  '@senars/health-status',
  '@senars/id',
  '@senars/json',
  '@senars/keyed-collection',
  '@senars/ledger',
  '@senars/lru-cache',
  '@senars/middleware',
  '@senars/numeric',
  '@senars/object',
  '@senars/origins',
  '@senars/prompt',
  '@senars/random',
  '@senars/rate-limit',
  '@senars/registry',
  '@senars/result',
  '@senars/retry',
  '@senars/shutdown',
  '@senars/similarity',
  '@senars/stats',
  '@senars/tally',
  '@senars/text',
  '@senars/truth-algebra',
  '@senars/truth-schema',
  '@senars/unify',
  '@senars/witness',
  '@senars/vite-config',
  '@senars/codec',
  '@senars/query',
  '@senars/state',
  '@senars/stream',
  '@senars/surface',
  '@senars/task',
  '@senars/reflex',
  '@senars/logics',
  '@senars/loop',
  '@senars/metta',
  '@senars/mining',
  '@senars/facade',
  '@senars/faculties',
  '@senars/oracles',
  '@senars/rl',
  '@senars/profiles',
  '@senars/ports',
  '@senars/proposal',
  '@senars/resources',
  '@senars/rlfp',
  '@senars/rules',
  '@senars/self',
  '@senars/strategies',
  '@senars/motor',
  '@senars/nl',
  '@senars/io',
  '@senars/meta',
  '@senars/feedback',
  '@senars/eval',
  '@senars/drives',
  '@senars/decision',
  '@senars/cooperation',
  '@senars/commands',
  '@senars/autonomy',
  '@senars/governance',
  '@senars/log',
  '@senars/events',
  '@senars/protocol',
  '@senars/kernel',
  '@senars/util',
  '@senars/learning',
  '@senars/cognitive',
  '@senars/memory',
  '@senars/nar',
  '@senars/agent',
  '@senars/tools',
  '@senars/engine',
  '@senars/economy',
  '@senars/focus',
  '@senars/imagination',
  '@senars/cortex',
  '@senars/replay',
  '@senars/config',
  '@senars/verification',
  '@senars/lenses',
  '@senars/federation',
  '@senars/worlds',
  '@senars/game',
  '@senars/agent',
  '@senars/otel',
  '@senars/contract',
  '@senars/client',
  '@senars/server',
];

async function buildPackage(pkg: string): Promise<void> {
  console.log(`\n=== Building ${pkg} ===`);
  try {
    execSync(`pnpm run --filter ${pkg} build`, { 
      cwd: ROOT, 
      stdio: 'inherit',
      timeout: 120000 
    });
    console.log(`✓ ${pkg} built successfully`);
  } catch (error) {
    console.error(`✗ Failed to build ${pkg}:`, error);
    throw error;
  }
}

async function main(): Promise<void> {
  console.log(`Building ${buildOrder.length} packages in order...`);
  
  for (const pkg of buildOrder) {
    await buildPackage(pkg);
  }
  
  console.log('\n✓ All packages built successfully!');
}

main().catch(() => process.exit(1));