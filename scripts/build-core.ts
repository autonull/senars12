#!/usr/bin/env node --experimental-strip-types

import { execSync } from 'child_process';
import { existsSync } from 'fs';
import { join } from 'path';

const ROOT = '/home/me/senars12';

// Core packages needed for server (in dependency order)
const corePackages = [
  // Level 0: No internal deps
  '@senars/types',
  '@senars/errors',
  '@senars/budget',
  '@senars/bag',
  '@senars/terms',
  '@senars/schemas',
  '@senars/events',
  '@senars/protocol',
  '@senars/kernel',
  '@senars/util',
  '@senars/log',
  '@senars/otel',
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
  '@senars/metrics',
  '@senars/contract',
  '@senars/client',
  '@senars/server',
];

async function buildPackage(pkg: string): Promise<boolean> {
  const pkgDir = join(ROOT, 'packages', pkg.replace('@senars/', ''));
  
  // Check if package exists and has package.json
  if (!existsSync(join(pkgDir, 'package.json'))) {
    console.log(`  Skipping ${pkg} (not found)`);
    return true;
  }
  
  console.log(`\n=== Building ${pkg} ===`);
  try {
    execSync(`pnpm run --filter ${pkg} build`, { 
      cwd: ROOT, 
      stdio: 'inherit',
      timeout: 120000 
    });
    console.log(`✓ ${pkg} built successfully`);
    return true;
  } catch (error) {
    console.error(`✗ Failed to build ${pkg}`);
    return false;
  }
}

async function main(): Promise<void> {
  console.log(`Building ${corePackages.length} core packages...`);
  
  let failed = 0;
  for (const pkg of corePackages) {
    const success = await buildPackage(pkg);
    if (!success) failed++;
  }
  
  if (failed > 0) {
    console.log(`\n✗ ${failed} packages failed to build`);
    process.exit(1);
  } else {
    console.log('\n✓ All core packages built successfully!');
  }
}

main().catch(() => process.exit(1));