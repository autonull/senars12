#!/usr/bin/env tsx

/**
 * Bug Fix Verification via Demo Comparison
 *
 * This script demonstrates how to use demo recordings to verify bug fixes:
 * 1. Record a baseline demonstrating the bug
 * 2. Apply the fix
 * 3. Record a new run with the fix
 * 4. Compare to verify the bug is fixed (regression from fail->pass)
 */

import { join } from 'node:path';
import { parseFlags } from '@senars/util/cli';
import { diffDemoTours, getScriptRoot, recordDemoTour } from './lib/demo-utils';

const ROOT = getScriptRoot(import.meta.url);

interface BugFixConfig {
  bugName: string;
  tour: string;
  headless: boolean;
  draft: boolean;
}

async function recordBuggyDemo(config: BugFixConfig): Promise<string> {
  const baselineName = `${config.bugName}-buggy`;
  console.log(`\n🐛 Recording buggy demo for "${config.bugName}"...`);

  const result = await recordDemoTour(ROOT, {
    tour: config.tour,
    headless: config.headless,
    draft: config.draft,
    baseline: baselineName,
  });

  if (result.code !== 0) {
    throw new Error(`Failed to record buggy demo: ${result.stderr}`);
  }

  console.log(`✅ Buggy baseline recorded: ${baselineName}`);
  return baselineName;
}

async function recordFixedDemo(config: BugFixConfig, _baselineName: string): Promise<string> {
  const currentName = `${config.bugName}-fixed`;
  console.log(`\n✅ Recording fixed demo for "${config.bugName}"...`);

  const result = await recordDemoTour(ROOT, {
    tour: config.tour,
    headless: config.headless,
    draft: config.draft,
    outputDir: join(ROOT, '.reports', 'demo-runs', currentName, config.tour),
  });

  if (result.code !== 0) {
    throw new Error(`Failed to record fixed demo: ${result.stderr}`);
  }

  console.log(`✅ Fixed demo recorded: ${currentName}`);
  return currentName;
}

async function verifyFix(
  root: string,
  baselineName: string,
  currentName: string,
  tour: string
): Promise<{ fixed: boolean; regressions: number; improvements: number }> {
  console.log(`\n🔍 Verifying fix: ${baselineName} vs ${currentName}...`);

  const timestamp = Date.now();
  const outputFile = `/tmp/bugfix-diff-${timestamp}.json`;
  const result = await diffDemoTours(
    root,
    baselineName,
    currentName,
    tour,
    false,
    true,
    outputFile
  );
  console.log(result.stdout);
  if (result.stderr) console.error(result.stderr);

  let fixed = false;
  let regressions = 0;
  let improvements = 0;

  try {
    const diffOutput = await import('node:fs').then((fs) =>
      fs.promises.readFile(outputFile, 'utf-8')
    );
    const diff = JSON.parse(diffOutput);

    for (const report of diff.reports) {
      for (const assertion of report.assertions) {
        if (assertion.changed) {
          if (assertion.baseline === false && assertion.current === true) {
            improvements++;
            console.log(`  🎉 IMPROVEMENT: ${assertion.id} (was FAIL, now PASS)`);
          } else if (assertion.baseline === true && assertion.current === false) {
            regressions++;
            console.log(`  💥 REGRESSION: ${assertion.id} (was PASS, now FAIL)`);
          }
        }
      }
    }

    fixed = improvements > 0 && regressions === 0;
  } catch {
    if (result.code === 1) {
      regressions = 1;
    } else {
      fixed = true;
    }
  }

  return { fixed, regressions, improvements };
}

async function main(): Promise<void> {
  const { has, str, list } = parseFlags();

  const bugName = str('--bug');
  // Default to 'observe' tour which has UI recording
  const tour = str('--tour', 'observe');
  const headless = !has('--no-headless');
  const draft = has('--draft');
  const skipBuggy = has('--skip-buggy');
  const skipFixed = has('--skip-fixed');
  const skipDiff = has('--skip-diff');

  if (!bugName) {
    console.error('Error: --bug <name> is required');
    console.error('Usage: pnpm tsx scripts/demo-bugfix-verify.ts --bug <bug-name> [--tour <tour>]');
    console.error('Available tours: imagine, induction, contradiction, drift, observe');
    process.exit(1);
  }

  const config: BugFixConfig = {
    bugName,
    tour,
    headless,
    draft,
  };

  console.log('🐛 Bug Fix Verification via Demo Comparison');
  console.log('═'.repeat(50));
  console.log(`Bug: ${bugName}`);
  console.log(`Tour: ${tour}`);
  console.log(`Headless: ${headless}`);
  console.log(`Draft: ${draft}`);

  let baselineName = `${bugName}-buggy`;
  let currentName = `${bugName}-fixed`;

  // Phase 1: Record buggy demo (demonstrates the bug)
  if (!skipBuggy) {
    baselineName = await recordBuggyDemo(config);
  }

  // Phase 2: User applies fix manually
  console.log('\n⏸️  PAUSED: Apply your fix now, then press Enter to continue...');
  console.log('   (In automated CI, this would be the step where you apply the fix)');
  await new Promise((resolve) => {
    process.stdin.once('data', () => resolve(void 0));
  });

  // Phase 3: Record fixed demo
  if (!skipFixed) {
    currentName = await recordFixedDemo(config, baselineName);
  }

  // Phase 4: Compare and verify
  if (!skipDiff) {
    const { fixed, regressions, improvements } = await verifyFix(
      ROOT,
      baselineName,
      currentName,
      tour
    );

    console.log('\n📊 Verification Result:');
    console.log(`  Improvements (fail→pass): ${improvements}`);
    console.log(`  Regressions (pass→fail): ${regressions}`);

    if (fixed) {
      console.log('\n✅ BUG FIX VERIFIED: The fix resolves the issue without regressions!');
      process.exit(0);
    } else if (regressions > 0) {
      console.error('\n❌ FIX FAILED: New regressions introduced!');
      process.exit(1);
    } else {
      console.warn('\n⚠️  INCONCLUSIVE: No improvements detected, but no regressions either.');
      process.exit(2);
    }
  }
}

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
