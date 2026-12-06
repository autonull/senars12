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

import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { parseFlags } from '@senars/util/cli';
import {
  diffDemoTours,
  generateDemoGallery,
  getScriptRoot,
  recordDemos,
  recordDemoTour,
  runCommand,
  runDiff,
  validateDemoArtifacts,
} from './lib/demo-utils';

const ROOT = getScriptRoot(import.meta.url);

interface CycleConfig {
  baselineName: string;
  currentName: string;
  tours: string[];
  headless: boolean;
  draft: boolean;
}

async function runSelfImprove(cycles: number): Promise<void> {
  console.log(`\n🔄 Running self-improvement for ${cycles} cycles...`);

  // Run self-improve-demo directly with tsx to avoid nested pnpm issues
  const tsxPath = join(ROOT, 'node_modules', '.bin', 'tsx');
  const cmd = tsxPath;
  const args = ['--tsconfig', 'tsconfig.root.json', 'scripts/self-improve-demo.ts'];

  const result = await runCommand(cmd, args, { cwd: ROOT, timeout: 600000 });

  if (result.code !== 0) {
    console.error(`Self-improvement failed: ${result.stderr}`);
    throw new Error('Self-improvement cycle failed');
  } else {
    console.log('Self-improvement completed');
    console.log(result.stdout);
  }
}

async function main(): Promise<void> {
  const { has, str, list } = parseFlags();

  const baselineName = str('--baseline', 'pre-improve');
  const currentName = str('--current', 'post-improve');
  const cycles = parseInt(str('--cycles', '1'), 10);
  // Use tour names from TOUR_REGISTRY: imagine, induction, contradiction, drift, observe
  const tours = str('--tours', 'imagine,induction,contradiction,drift,observe').split(',');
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
    await recordDemos(ROOT, { headless, draft, baseline: baselineName }, tours, 'baseline');
    if (!skipValidate) {
      await validateDemoArtifacts(ROOT, {
        baseline: baselineName,
        checkManifests: true,
        checkAssertions: true,
      });
    }
  }

  // Phase 2: Run self-improvement
  if (!skipImprove) {
    await runSelfImprove(cycles);
  }

  // Phase 3: Record current (post-improvement)
  if (!skipRecord) {
    await recordDemos(
      ROOT,
      { headless, draft, outputDir: join(ROOT, '.reports', 'demo-runs', currentName) },
      tours,
      'current (post-improvement)'
    );
    if (!skipValidate) {
      await validateDemoArtifacts(ROOT, {
        baseline: currentName,
        checkManifests: true,
        checkAssertions: true,
      });
    }
  }

  // Phase 4: Diff
  if (!skipDiff) {
    console.log(`\n🔍 Comparing ${baselineName} vs ${currentName}...`);
    await runDiff(ROOT, baselineName, currentName, tours);
  }

  // Phase 5: Generate gallery
  if (!skipGallery) {
    console.log('\n🎨 Generating gallery...');
    const result = await generateDemoGallery(ROOT, join(ROOT, 'docs', 'demos'));
    console.log(result.stdout);
  }

  console.log('\n✨ Self-Improvement with Demo Integration Complete!');
  console.log(`\nResults:`);
  console.log(`  Baseline: .reports/demo-baselines/${baselineName}/`);
  console.log(`  Current:  .reports/demo-runs/${currentName}/`);
  console.log(`  Gallery:  docs/demos/index.html`);
  console.log(
    `\nView diff: pnpm senars demo diff --baseline ${baselineName} --current ${currentName}`
  );
}

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
