#!/usr/bin/env tsx
/**
 * Demo CI Regression Detection
 *
 * Runs demo recordings and compares against baselines to detect regressions.
 * Exits with non-zero code if any regressions detected.
 *
 * Usage:
 *   pnpm demo:ci --baseline v1.0 --current latest
 *   pnpm demo:ci --baseline v1.0 --record-new --compare
 */

import { parseFlags } from '@senars/util/cli';
import { spawn, spawnSync } from 'node:child_process';
import { readFileSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = resolve(__dirname, '..');

interface CIConfig {
  baseline: string;
  current?: string;
  tours: string[];
  recordNew: boolean;
  compare: boolean;
  headless: boolean;
  draft: boolean;
  failOnWarning: boolean;
  outputDir?: string;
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

async function recordDemos(config: CIConfig, label: string, outputDir: string, isBaseline: boolean = false): Promise<void> {
  console.log(`\n📹 Recording ${label} demos...`);

  for (const tour of config.tours) {
    const cmd = 'pnpm';
    const args = [
      'senars', 'demo', 'record',
      '--tour', tour,
      config.headless ? '--headless' : '--no-headless',
      config.draft ? '--draft' : '--final',
    ];

    if (isBaseline) {
      args.push('--baseline', outputDir);
    } else {
      args.push('--output', join(outputDir, tour));
    }

    console.log(`  Recording ${tour}...`);
    const result = await runCommand(cmd, args);

    if (result.code !== 0) {
      console.error(`  ✗ Failed to record ${tour}: ${result.stderr}`);
      throw new Error(`Recording failed for ${tour}`);
    } else {
      console.log(`  ✓ ${tour} recorded`);
    }
  }
}

async function runDiff(baselineName: string, currentName: string, tours: string[], failOnWarning: boolean): Promise<{ regressions: number; warnings: number }> {
  console.log(`\n🔍 Comparing ${baselineName} vs ${currentName}...`);

  let totalRegressions = 0;
  let totalWarnings = 0;

  for (const tour of tours) {
    const cmd = 'pnpm';
    const args = [
      'senars', 'demo', 'diff',
      '--baseline', baselineName,
      '--current', currentName,
      '--tour', tour,
      '--output', `/tmp/diff-${tour}-${Date.now()}.json`,
    ];

    console.log(`\n  Diffing ${tour}...`);
    const result = await runCommand(cmd, args);
    console.log(result.stdout);
    if (result.stderr) console.error(result.stderr);

    // Parse the JSON output for regression count
    try {
      const diffOutput = readFileSync(args[args.length - 1], 'utf-8');
      const diff = JSON.parse(diffOutput);
      const tourRegressions = diff.reports.flatMap((r: any) => r.assertions)
        .filter((a: any) => a.baseline && !a.current && a.changed).length;
      const tourWarnings = diff.reports.flatMap((r: any) => r.assertions)
        .filter((a: any) => a.baseline !== a.current && a.changed && a.severity === 'warning').length;

      totalRegressions += tourRegressions;
      totalWarnings += tourWarnings;

      console.log(`  ${tour}: ${tourRegressions} regression(s), ${tourWarnings} warning(s)`);
    } catch {
      // Fallback: check exit code
      if (result.code === 1) {
        console.log(`  ${tour}: regressions detected (exit code 1)`);
        totalRegressions++;
      }
    }
  }

  return { regressions: totalRegressions, warnings: totalWarnings };
}

async function validateDemos(name: string, tours: string[]): Promise<void> {
  console.log(`\n✅ Validating ${name} demos...`);

  const cmd = 'pnpm';
  const args = [
    'demo:validate',
    '--baseline', name,
    '--check-manifests',
    '--check-assertions',
  ];

  const result = await runCommand(cmd, args);
  console.log(result.stdout);
  if (result.stderr) console.error(result.stderr);

  if (result.code !== 0) {
    throw new Error(`Validation failed for ${name}`);
  }
}

async function generateGallery(): Promise<void> {
  console.log('\n🎨 Generating gallery...');
  const result = await runCommand('pnpm', ['demo:gallery', '--output', 'docs/demos']);
  console.log(result.stdout);
}

async function main(): Promise<void> {
  const { has, str, list } = parseFlags();

  const baseline = str('--baseline');
  const current = str('--current');
  const tours = (str('--tours') ?? 'arcade,repl,observe,dashboard').split(',');
  const recordNew = has('--record-new');
  const recordBaseline = has('--record-baseline');
  const compare = has('--compare') || has('--compare-new');
  const headless = !has('--no-headless');
  const draft = has('--draft');
  const failOnWarning = has('--fail-on-warning');
  const outputDir = str('--output') ?? join(ROOT, '.reports', 'demo-ci');
  const skipValidate = has('--skip-validate');
  const skipGallery = has('--skip-gallery');

  if (!baseline) {
    console.error('Error: --baseline is required');
    process.exit(1);
  }

  const config: CIConfig = {
    baseline,
    current,
    tours,
    recordNew,
    compare,
    headless,
    draft,
    failOnWarning,
    outputDir,
  };

  console.log('🚀 Demo CI Regression Detection');
  console.log('═'.repeat(50));
  console.log(`Baseline: ${baseline}`);
  console.log(`Current:  ${current ?? 'auto (new recording)'}`);
  console.log(`Tours:    ${tours.join(', ')}`);
  console.log(`Headless: ${headless}`);
  console.log(`Draft:    ${draft}`);
  console.log(`Fail on warning: ${failOnWarning}`);

  let currentName = current;
  let hasRegressions = false;

  try {
    // Phase 0: Record baseline if requested
    if (recordBaseline) {
      await recordDemos(config, 'baseline', baseline, true);
      if (!skipValidate) {
        await validateDemos(baseline, tours);
      }
    }

    // Phase 1: Record new demos if requested
    if (recordNew) {
      if (!currentName) {
        currentName = `ci-${Date.now()}`;
      }
      await recordDemos(config, 'current', join(ROOT, '.reports', 'demo-runs', currentName));
      if (!skipValidate) {
        await validateDemos(currentName, tours);
      }
    }

    // Phase 2: Compare with baseline
    if (compare && currentName) {
      const { regressions, warnings } = await runDiff(baseline, currentName, tours, failOnWarning);

      if (regressions > 0) {
        console.error(`\n❌ ${regressions} regression(s) detected!`);
        hasRegressions = true;
      }

      if (warnings > 0) {
        console.warn(`\n⚠️  ${warnings} warning(s) detected`);
        if (failOnWarning) {
          hasRegressions = true;
        }
      }

      if (!hasRegressions) {
        console.log('\n✅ No regressions detected!');
      }
    }

    // Phase 3: Generate gallery
    if (!skipGallery) {
      await generateGallery();
    }

    console.log('\n📊 CI Summary:');
    console.log(`  Baseline: .reports/demo-baselines/${baseline}/`);
    console.log(`  Current:  .reports/demo-runs/${currentName}/`);
    console.log(`  Gallery:  docs/demos/index.html`);

    if (hasRegressions) {
      console.error('\n💥 CI FAILED: Regressions detected');
      process.exit(1);
    } else {
      console.log('\n✅ CI PASSED: No regressions');
      process.exit(0);
    }
  } catch (error) {
    console.error('\n💥 CI ERROR:', error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});