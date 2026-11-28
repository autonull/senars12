#!/usr/bin/env tsx
/**
 * Self-Improvement with Demo Integration
 *
 * This script demonstrates the self-improvement cycle integrated with demo recording:
 * 1. Record baseline demos
 * 2. Run self-improvement cycle (via existing self-improve-demo)
 * 3. Record comparison demos
 * 4. Diff to detect regressions/improvements
 * 5. Generate gallery
 */

import { parseFlags } from '@senars/util/cli';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = resolve(__dirname, '..');

interface CycleConfig {
  baselineName: string;
  currentName: string;
  tours: string[];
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

async function recordDemos(config: CycleConfig, label: string, outputDir: string): Promise<void> {
  console.log(`\n📹 Recording ${label} demos...`);

  for (const tour of config.tours) {
    const cmd = 'pnpm';
    const args = [
      'senars', 'demo', 'record',
      '--tour', tour,
      '--output', join(outputDir, tour),
      config.headless ? '--headless' : '--no-headless',
      config.draft ? '--draft' : '--final',
    ];

    console.log(`  Recording ${tour}...`);
    const result = await runCommand(cmd, args);

    if (result.code !== 0) {
      console.error(`  ✗ Failed to record ${tour}: ${result.stderr}`);
    } else {
      console.log(`  ✓ ${tour} recorded`);
    }
  }
}

async function runSelfImprove(cycles: number): Promise<void> {
  console.log(`\n🔄 Running self-improvement for ${cycles} cycles...`);

  const cmd = 'pnpm';
  const args = ['self-improve-demo'];

  const result = await runCommand(cmd, args);

  if (result.code !== 0) {
    console.error(`Self-improvement failed: ${result.stderr}`);
    throw new Error('Self-improvement cycle failed');
  } else {
    console.log('Self-improvement completed');
    console.log(result.stdout);
  }
}

async function diffDemos(baselineName: string, currentName: string, tours: string[]): Promise<{ regressions: number; improvements: number }> {
  console.log(`\n🔍 Comparing ${baselineName} vs ${currentName}...`);

  let totalRegressions = 0;
  let totalImprovements = 0;

  for (const tour of tours) {
    const cmd = 'pnpm';
    const args = [
      'senars', 'demo', 'diff',
      '--baseline', baselineName,
      '--current', currentName,
      '--tour', tour,
    ];

    console.log(`\n  Diffing ${tour}...`);
    const result = await runCommand(cmd, args);
    console.log(result.stdout);
    if (result.stderr) console.error(result.stderr);

    if (result.code === 1) {
      totalRegressions++;
    }
  }

  return { regressions: totalRegressions, improvements: totalImprovements };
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
}

async function generateGallery(): Promise<void> {
  console.log('\n🎨 Generating gallery...');
  const result = await runCommand('pnpm', ['demo:gallery', '--output', 'docs/demos']);
  console.log(result.stdout);
}

async function main(): Promise<void> {
  const { has, str, list } = parseFlags();

  const baselineName = str('--baseline', 'pre-improve');
  const currentName = str('--current', 'post-improve');
  const cycles = parseInt(str('--cycles', '1'), 10);
  const tours = (str('--tours', 'arcade,repl,observe,dashboard')).split(',');
  const headless = !has('--no-headless');
  const draft = has('--draft');
  const skipRecord = has('--skip-record');
  const skipImprove = has('--skip-improve');
  const skipDiff = has('--skip-diff');
  const skipValidate = has('--skip-validate');
  const skipGallery = has('--skip-gallery');

  const config: CycleConfig = {
    baselineName,
    currentName,
    tours,
    headless,
    draft,
  };

  console.log('🚀 Self-Improvement with Demo Integration');
  console.log('═'.repeat(50));
  console.log(`Baseline: ${baselineName}`);
  console.log(`Current:  ${currentName}`);
  console.log(`Cycles:   ${cycles}`);
  console.log(`Tours:    ${tours.join(', ')}`);
  console.log(`Headless: ${headless}`);
  console.log(`Draft:    ${draft}`);

  // Phase 1: Record baseline
  if (!skipRecord) {
    await recordDemos(config, 'baseline', join(ROOT, '.reports', 'demo-baselines', baselineName));
    if (!skipValidate) {
      await validateDemos(baselineName, tours);
    }
  }

  // Phase 2: Run self-improvement
  if (!skipImprove) {
    await runSelfImprove(cycles);
  }

  // Phase 3: Record current (post-improvement)
  if (!skipRecord) {
    await recordDemos(config, 'current (post-improvement)', join(ROOT, '.reports', 'demo-runs', currentName));
    if (!skipValidate) {
      await validateDemos(currentName, tours);
    }
  }

  // Phase 4: Diff
  if (!skipDiff) {
    await diffDemos(baselineName, currentName, tours);
  }

  // Phase 5: Generate gallery
  if (!skipGallery) {
    await generateGallery();
  }

  console.log('\n✨ Self-Improvement with Demo Integration Complete!');
  console.log(`\nResults:`);
  console.log(`  Baseline: .reports/demo-baselines/${baselineName}/`);
  console.log(`  Current:  .reports/demo-runs/${currentName}/`);
  console.log(`  Gallery:  docs/demos/index.html`);
  console.log(`\nView diff: pnpm senars demo diff --baseline ${baselineName} --current ${currentName}`);
}

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});