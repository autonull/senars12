import type { Flags } from '@senars/util/cli';
import { getObserveProgram, type ScenarioProfile } from '../programs.js';
import { observeRun, type ObserveRunResult } from '../run/index.js';
import { readBundle, type Manifest } from '../bundle.js';
import { fail, applySurfaceOptions } from './helpers.js';
import { join } from 'node:path';
import { existsSync, readdirSync, readFileSync, promises as fs } from 'node:fs';
import { createHash } from 'node:crypto';
import { runDriftGate } from '../drift.js';
import { execSync } from 'node:child_process';
import { Paths } from '../bundle.js';
import { readRepairTask } from '../task.js';

/**
 * V1: Deterministic Replay Gate
 * Runs the same program with 5 different seeds and verifies byte-identical bundles
 */
async function cmdVgateReplay(flags: Flags, { deps }: { deps: any }): Promise<number> {
  const programId = flags.str('--program', '');
  if (!programId) return fail('Error: --program required');

  const seeds = flags.str('--seeds', '').split(',').filter(Boolean);
  const seedCount = flags.num('--count', seeds.length || 5);

  const seedsToUse = seeds.length > 0 ? seeds : Array.from({ length: seedCount }, (_, i) => `replay-seed-${i + 1}`);
  
  const out = process.stdout;
  out.write(`V1 Replay Gate: Running ${programId} with ${seedsToUse.length} seeds...\n`);
  
  const bundles: ObserveRunResult[] = [];
  let firstBundleHash: string | null = null;
  let allMatch = true;

  for (let i = 0; i < seedsToUse.length; i++) {
    const seed = seedsToUse[i];
    out.write(`  [${i + 1}/${seedsToUse.length}] Seed: ${seed}\n`);
    const program = await getObserveProgram(programId as ScenarioProfile, seed);
    applySurfaceOptions(program, flags);
    
    try {
      const result = await observeRun({ program, deps, runReview: false });
      out.write(`    Verdict: ${result.verdict.overall.toUpperCase()}\n`);
      bundles.push(result);
      
      // Calculate bundle hash (simplified: hash of key files)
      const bundleHash = await computeBundleHash(result.bundleDir);
      out.write(`    Hash: ${bundleHash.slice(0, 16)}\n`);
      
      if (firstBundleHash === null) {
        firstBundleHash = bundleHash;
      } else if (bundleHash !== firstBundleHash) {
        allMatch = false;
        out.write(`    ❌ MISMATCH: Bundle differs from first run!\n`);
      }
    } catch (error) {
      out.write(`    ❌ FAILED: ${error instanceof Error ? error.message : String(error)}\n`);
      allMatch = false;
    }
  }

  if (allMatch && firstBundleHash) {
    out.write(`\n✅ V1 PASSED: All ${seedsToUse.length} runs produced byte-identical bundles\n`);
  } else {
    out.write(`\n❌ V1 FAILED: Bundles are not deterministic\n`);
  }
  
  // Flush stdout before exit
  await new Promise(resolve => setTimeout(resolve, 100));
  return allMatch && firstBundleHash ? 0 : 1;
}

/**
 * V2: Repair Promotion Gate
 * Verifies that promoted fixes pass the full observation suite
 */
async function cmdVgatePromote(flags: Flags, { deps }: { deps: any }): Promise<number> {
  const runId = flags.str('--run', '');
  if (!runId) return fail('Error: --run required (runId of repair task to verify)');

  console.log(`V2 Promotion Gate: Verifying repair task from run ${runId}...`);
  
  // Load the repair task
  const { readRepairTask } = await import('../task.js');
  let repairTask;
  try {
    repairTask = await readRepairTask(runId);
  } catch (error) {
    return fail(`Failed to read repair task: ${error instanceof Error ? error.message : String(error)}`);
  }

  if (repairTask.status !== 'promoted') {
    return fail(`Repair task ${runId} is not promoted (status: ${repairTask.status})`);
  }

  // Run the full observation suite on the promoted commit
  const programs = await import('../programs.js').then(m => m.listObservePrograms());
  
  let allPassed = true;
  for (const program of programs) {
    applySurfaceOptions(program, flags);
    console.log(`  Running ${program.name}...`);
    const result = await observeRun({ program, deps, runReview: false });
    
    if (result.verdict.overall !== 'pass') {
      console.log(`    ❌ ${program.name}: ${result.verdict.overall.toUpperCase()}`);
      allPassed = false;
    } else {
      console.log(`    ✅ ${program.name}: PASS`);
    }
  }

  if (allPassed) {
    console.log(`\n✅ V2 PASSED: All programs pass after promotion`);
    return 0;
  } else {
    console.log(`\n❌ V2 FAILED: Some programs failed after promotion`);
    return 1;
  }
}

/**
 * V3: Performance Regression Gate
 * Compares current performance against baselines
 */
async function cmdVgatePerf(flags: Flags, { deps }: { deps: any }): Promise<number> {
  const threshold = flags.num('--threshold', 0.05); // 5% default
  const baselineDir = flags.str('--baseline', '.cache/observe/baselines');
  
  console.log(`V3 Performance Gate: Checking for regressions > ${(threshold * 100).toFixed(1)}%...`);
  
  // Load baselines
  const baselines = await loadBaselines(baselineDir);
  if (Object.keys(baselines).length === 0) {
    console.log('  No baselines found. Run with --capture-baseline first.');
    return 0; // Not a failure, just no data
  }

  const programs = await import('../programs.js').then(m => m.listObservePrograms());
  let hasRegression = false;

  for (const program of programs) {
    if (!baselines[program.name]) continue;
    
    applySurfaceOptions(program, flags);
    const result = await observeRun({ program, deps, runReview: false });
    
    const currentDuration = result.duration_ms;
    const baselineDuration = baselines[program.name].durationMs;
    const regression = (currentDuration - baselineDuration) / baselineDuration;
    
    const status = regression > threshold ? '❌ REGRESSION' : regression < -threshold ? '✅ IMPROVED' : '✅ OK';
    console.log(`  ${program.name}: ${currentDuration}ms vs ${baselineDuration}ms baseline (${(regression * 100).toFixed(1)}%) ${status}`);
    
    if (regression > threshold) hasRegression = true;
  }

  if (hasRegression) {
    console.log(`\n❌ V3 FAILED: Performance regression detected > ${(threshold * 100).toFixed(1)}%`);
    return 1;
  } else {
    console.log(`\n✅ V3 PASSED: No performance regressions`);
    return 0;
  }
}

/**
 * V4: Schema Drift Gate
 * Verifies generated artifacts match committed schemas
 */
async function cmdVgateDrift(flags: Flags, { deps }: { deps: any }): Promise<number> {
  console.log('V4 Schema Drift Gate: Checking for schema drift...');
  
  // Run drift check against baseline fixtures
  const programs = await import('../programs.js').then(m => m.listObservePrograms());
  let hasDrift = false;
  
  for (const program of programs) {
    applySurfaceOptions(program, flags);
    const result = await observeRun({ program, deps, runReview: false });
    const driftResult = await runDriftGate(result.runId);
    
    if (!driftResult.passed) {
      console.log(`  ❌ ${program.name}: Drift detected`);
      for (const detail of driftResult.details) {
        console.log(`    - ${detail}`);
      }
      hasDrift = true;
    } else {
      console.log(`  ✅ ${program.name}: No drift`);
    }
  }

  if (hasDrift) {
    console.log(`\n❌ V4 FAILED: Schema drift detected`);
    return 1;
  } else {
    console.log('\n✅ V4 PASSED: No schema drift');
    return 0;
  }
}

/**
 * V5: Self-Improvement Audit Gate
 * Verifies traceable lineage of all repairs
 */
async function cmdVgateAudit(flags: Flags): Promise<number> {
  console.log('V5 Audit Gate: Verifying repair lineage...');
  
  const result = await verifyAuditTrail();
  
  if (result.valid) {
    console.log(`\n✅ V5 PASSED: Audit trail valid (${result.tasksChecked} tasks checked)`);
    return 0;
  } else {
    console.log(`\n❌ V5 FAILED: Audit trail issues:`);
    for (const issue of result.issues) {
      console.log(`  - ${issue}`);
    }
    return 1;
  }
}

/**
 * Verify audit trail for all repair tasks
 */
async function verifyAuditTrail(): Promise<{ valid: boolean; tasksChecked: number; issues: string[] }> {
  const { join } = await import('node:path');
  
  const issues: string[] = [];
  let tasksChecked = 0;
  
  try {
    const entries = await fs.readdir(Paths.tasks);
    for (const entry of entries) {
      if (!entry.endsWith('.json')) continue;
      
      try {
        const task = await readRepairTask(entry.replace('.json', ''));
        tasksChecked++;
        
        // Verify task has required fields for traceability
        if (!task.taskId) issues.push(`${entry}: missing taskId`);
        if (!task.baselineRunId) issues.push(`${entry}: missing baselineRunId`);
        if (!task.baselineGitSha) issues.push(`${entry}: missing baselineGitSha`);
        if (!task.signature) issues.push(`${entry}: missing signature`);
        if (!task.hypothesis) issues.push(`${entry}: missing hypothesis`);
        if (!task.suggestedPatches && task.status === 'promoted') {
          issues.push(`${entry}: promoted but no suggestedPatches`);
        }
        
        // Verify git SHA exists
        if (task.baselineGitSha) {
          try {
            const { execSync } = await import('node:child_process');
            execSync(`git cat-file -t ${task.baselineGitSha}`, { stdio: 'ignore' });
          } catch {
            issues.push(`${entry}: baselineGitSha ${task.baselineGitSha} not found in git history`);
          }
        }
        
        // Verify baseline run bundle exists
        if (task.baselineRunId) {
          const { findBundle } = await import('../bundle.js');
          if (!findBundle(task.baselineRunId)) {
            issues.push(`${entry}: baseline run bundle ${task.baselineRunId} not found`);
          }
        }
      } catch (error) {
        issues.push(`${entry}: failed to read - ${error instanceof Error ? error.message : String(error)}`);
      }
    }
  } catch {
    // No tasks directory is OK
  }
  
  return { valid: issues.length === 0, tasksChecked, issues };
}

/**
 * Run all V-gates
 */
async function cmdVgateAll(flags: Flags, { deps }: { deps: any }): Promise<number> {
  console.log('Running all V-gates...\n');
  
  const gates = [
    { name: 'V1 Replay', fn: cmdVgateReplay },
    { name: 'V2 Promotion', fn: cmdVgatePromote },
    { name: 'V3 Performance', fn: cmdVgatePerf },
    { name: 'V4 Drift', fn: cmdVgateDrift },
    { name: 'V5 Audit', fn: cmdVgateAudit },
  ];
  
  let allPassed = true;
  
  for (const gate of gates) {
    console.log(`\n=== ${gate.name} ===`);
    try {
      const result = await gate.fn(flags, { deps });
      if (result !== 0) allPassed = false;
    } catch (error) {
      console.log(`❌ ${gate.name} errored: ${error instanceof Error ? error.message : String(error)}`);
      allPassed = false;
    }
  }
  
  console.log(`\n${'='.repeat(40)}`);
  console.log(allPassed ? '✅ ALL V-GATES PASSED' : '❌ SOME V-GATES FAILED');
  return allPassed ? 0 : 1;
}

async function computeBundleHash(bundleDir: string): Promise<string> {
  const files = readdirSync(bundleDir, { recursive: true })
    .filter(f => typeof f === 'string' && f.endsWith('.json'))
    .sort();
  
  const hash = createHash('sha256');
  for (const file of files) {
    const content = readFileSync(join(bundleDir, file));
    hash.update(content);
  }
  return hash.digest('hex');
}

async function loadBaselines(baselineDir: string): Promise<Record<string, { durationMs: number }>> {
  const baselineFile = join(baselineDir, 'perf-baselines.json');
  if (!existsSync(baselineFile)) return {};
  
  try {
    return JSON.parse(readFileSync(baselineFile, 'utf-8'));
  } catch {
    return {};
  }
}

export const vgateCommand = {
  name: 'vgate',
  description: 'Run validation gates (V1-V5)',
  usage: 'senars observe vgate <replay|promote|perf|drift|audit|all> [options]',
  execute: async (flags: Flags, { deps }: { deps: any }): Promise<number> => {
    const subcommand = flags.positional[0] || 'all';
    
    switch (subcommand) {
      case 'replay':
        return cmdVgateReplay(flags, { deps });
      case 'promote':
        return cmdVgatePromote(flags, { deps });
      case 'perf':
        return cmdVgatePerf(flags, { deps });
      case 'drift':
        return cmdVgateDrift(flags, { deps });
      case 'audit':
        return cmdVgateAudit(flags);
      case 'all':
      default:
        return cmdVgateAll(flags, { deps });
    }
  },
};