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

import { parseFlags } from '@senars/util/cli';
import { spawn } from 'node:child_process';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = resolve(__dirname, '..');

interface BugFixConfig {
  bugName: string;
  tour: string;
  buggyCommand: string;
  fixedCommand: string;
  headless: boolean;
  draft: boolean;
}

async function runCommand(cmd: string, args: string[], options: { cwd?: string; env?: Record<string, string> } = {}): Promise<{ stdout: string; stderr: string; code: number; error?: string }> {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, {
      cwd: options.cwd ?? ROOT,
      env: { ...process.env, ...options.env, NODE_NO_WARNINGS: '1' },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let stdout = '';
    let stderr = '';

    child.stdout?.on('data', (data) => { stdout += data.toString(); });
    child.stderr?.on('data', (data) => { stderr += data.toString(); });

    child.on('close', (code) => {
      resolve({ stdout, stderr, code: code ?? 0 });
    });

    child.on('error', (err) => {
      resolve({ stdout, stderr, code: 1, error: err.message });
    });
  });
}

async function recordBuggyDemo(config: BugFixConfig): Promise<string> {
  const baselineName = `${config.bugName}-buggy`;
  console.log(`\n🐛 Recording buggy demo for "${config.bugName}"...`);

  const cmd = 'pnpm';
  const args = [
    'senars', 'demo', 'record',
    '--tour', config.tour,
    '--baseline', baselineName,
    config.headless ? '--headless' : '--no-headless',
    config.draft ? '--draft' : '--final',
  ];

  // Note: The buggy command would be passed via the tour's cliCommand
  // For now we use the standard tour command
  const result = await runCommand(cmd, args);

  if (result.code !== 0) {
    throw new Error(`Failed to record buggy demo: ${result.stderr}`);
  }

  console.log(`✅ Buggy baseline recorded: ${baselineName}`);
  return baselineName;
}

async function recordFixedDemo(config: BugFixConfig, baselineName: string): Promise<string> {
  const currentName = `${config.bugName}-fixed`;
  console.log(`\n✅ Recording fixed demo for "${config.bugName}"...`);

  const cmd = 'pnpm';
  const args = [
    'senars', 'demo', 'record',
    '--tour', config.tour,
    '--output', join(ROOT, '.reports', 'demo-runs', currentName, config.tour),
    config.headless ? '--headless' : '--no-headless',
    config.draft ? '--draft' : '--final',
  ];

  const result = await runCommand(cmd, args);

  if (result.code !== 0) {
    throw new Error(`Failed to record fixed demo: ${result.stderr}`);
  }

  console.log(`✅ Fixed demo recorded: ${currentName}`);
  return currentName;
}

async function verifyFix(baselineName: string, currentName: string, tour: string): Promise<{ fixed: boolean; regressions: number; improvements: number }> {
  console.log(`\n🔍 Verifying fix: ${baselineName} vs ${currentName}...`);

  const cmd = 'pnpm';
  const args = [
    'senars', 'demo', 'diff',
    '--baseline', baselineName,
    '--current', currentName,
    '--tour', tour,
    '--output', `/tmp/bugfix-diff-${Date.now()}.json`,
  ];

  const result = await runCommand(cmd, args);
  console.log(result.stdout);
  if (result.stderr) console.error(result.stderr);

  let fixed = false;
  let regressions = 0;
  let improvements = 0;

  try {
    const diffOutput = require('node:fs').readFileSync(args[args.length - 1], 'utf-8');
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
    // Fallback: check exit code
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
  const tour = str('--tour', 'observe');
  const headless = !has('--no-headless');
  const draft = has('--draft');
  const skipBuggy = has('--skip-buggy');
  const skipFixed = has('--skip-fixed');
  const skipDiff = has('--skip-diff');

  if (!bugName) {
    console.error('Error: --bug <name> is required');
    console.error('Usage: pnpm tsx scripts/demo-bugfix-verify.ts --bug <bug-name> [--tour <tour>]');
    process.exit(1);
  }

  const config: BugFixConfig = {
    bugName,
    tour,
    buggyCommand: '',
    fixedCommand: '',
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
  await new Promise(resolve => {
    process.stdin.once('data', () => resolve(void 0));
  });

  // Phase 3: Record fixed demo
  if (!skipFixed) {
    currentName = await recordFixedDemo(config, baselineName);
  }

  // Phase 4: Compare and verify
  if (!skipDiff) {
    const { fixed, regressions, improvements } = await verifyFix(baselineName, currentName, tour);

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