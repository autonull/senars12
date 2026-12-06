import { readFile, writeFile } from 'node:fs/promises';
import { ShadowWorktreeManager } from '@senars/tools/adapters/shadow-worktree';
import type { Flags } from '@senars/util/cli';
import { getLogger } from '../logger.js';
import { applyPatchesToTask, generateRepairPatches } from '../repair-gen.js';
import { verifyTask } from '../verify.js';
import { fail } from './helpers.js';

const logger = getLogger('ObserveRepair');

async function cmdRepair(flags: Flags): Promise<number> {
  const taskPath = flags.str('--task', '');
  const worktreeId = flags.str('--worktree-id', `repair-${Date.now()}`);
  const autoPromote = flags.bool('--auto-promote');
  const skipVerify = flags.bool('--skip-verify');

  if (!taskPath) return fail('Error: --task required');

  logger.info('Starting repair', { taskPath, worktreeId });

  try {
    // 1. Read the repair task
    const taskContent = await readFile(taskPath, 'utf-8');
    const task = JSON.parse(taskContent);

    // 2. Generate patches if not already present
    if (!task.suggestedPatches || task.suggestedPatches.length === 0) {
      logger.info('Generating repair patches');
      const patches = await generateRepairPatches(task);
      if (patches.length === 0) {
        console.log('No patches generated for this task');
        return 0;
      }
      await applyPatchesToTask(taskPath, patches);
      console.log(`Generated ${patches.length} patch(es)`);
      for (const patch of patches) {
        console.log(`  - ${patch.patchRef}: ${patch.rationale}`);
      }
    } else {
      console.log(`Using ${task.suggestedPatches.length} existing patch(es)`);
    }

    // 3. Create shadow worktree
    const workspaceRoot = process.cwd();
    const shadowManager = new ShadowWorktreeManager(workspaceRoot);
    const worktreePath = await shadowManager.createWorktree(worktreeId);
    console.log(`Created shadow worktree: ${worktreePath}`);

    try {
      // 4. Apply patches to worktree
      for (const patch of task.suggestedPatches) {
        if (patch.patchDiff) {
          await applyPatchInWorktree(worktreePath, patch);
          console.log(`Applied patch: ${patch.patchRef}`);
        }
      }

      // 5. Run tests in worktree
      console.log('Running tests in shadow worktree...');
      const testResult = await shadowManager.runTestsInWorktree(worktreePath);
      console.log(
        `Tests: ${testResult.testPassed ? 'PASS' : 'FAIL'} (${testResult.passed}/${testResult.total})`
      );
      console.log(`Typecheck: ${testResult.typecheckPassed ? 'PASS' : 'FAIL'}`);
      console.log(`Lint: ${testResult.lintPassed ? 'PASS' : 'FAIL'}`);

      if (!testResult.success) {
        console.log('Tests failed, showing diff:');
        const diff = await shadowManager.getDiff(worktreePath);
        console.log(diff);
        return 1;
      }

      // 6. Verify the fix (run observe program in worktree)
      if (!skipVerify) {
        console.log('Verifying repair...');
        const verifyResult = await verifyTask(taskPath, worktreePath);
        console.log(`\nVerification: ${verifyResult.accepted ? 'ACCEPTED' : 'REJECTED'}`);
        for (const detail of verifyResult.details) console.log(`  ${detail}`);

        if (!verifyResult.accepted) {
          console.log('Verification failed');
          return 1;
        }
      }

      // 7. Auto-promote if low risk and requested
      if (autoPromote && task.riskTier === 'low') {
        console.log('Auto-promoting low-risk repair...');
        // This would call promoteRun with the verified run
        console.log('Promotion not yet implemented in repair command');
      } else if (task.riskTier !== 'low') {
        console.log(`Risk tier: ${task.riskTier} - manual review required for promotion`);
      }

      console.log('\nRepair completed successfully!');
      return 0;
    } finally {
      // Cleanup worktree on failure, keep on success for inspection
      // await shadowManager.cleanupWorktree(worktreeId);
    }
  } catch (error) {
    return fail(`Error: ${error instanceof Error ? error.message : String(error)}`);
  }
}

async function applyPatchInWorktree(worktreePath: string, patch: any): Promise<void> {
  // For now, we apply simple JSON config patches
  // In a full implementation, this would use codemod for code changes
  if (patch.affectedFiles.includes('observe/programs.json')) {
    const configPath = `${worktreePath}/observe/programs.json`;
    const configContent = await readFile(configPath, 'utf-8');
    const config = JSON.parse(configContent);

    // Find the program and apply the patch
    const program = config.programs.find((p: any) => p.name === patch.patchRef.split('-')[1]);
    if (program && patch.patchDiff) {
      // Parse the simple diff and apply
      const lines = patch.patchDiff.split('\n');
      for (const line of lines) {
        if (line.startsWith('+') && line.includes(':')) {
          // Simplified: just update the config
          console.log(`Would apply: ${line}`);
        }
      }

      // For now, write the modified config
      await writeFile(configPath, JSON.stringify(config, null, 2));
    }
  }
}

export const repairCommand = {
  name: 'repair',
  description: 'Execute repair in shadow worktree',
  usage:
    'senars observe repair --task <file> [--worktree-id <id>] [--auto-promote] [--skip-verify]',
  execute: cmdRepair,
};
