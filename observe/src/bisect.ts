import { execSync } from 'node:child_process';
import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import { findBundle, Paths, readBundle } from './bundle.js';
import { getLogger } from './logger.js';
import { getObserveProgram } from './programs.js';
import { observeRun } from './run/index.js';
import type { RepairTask, ScenarioProfile } from './schema.js';

const logger = getLogger('ObserveBisect');

export interface BisectResult {
  badCommit: string;
  testedCommits: Array<{ sha: string; eventDigest: string; match: boolean; taskId?: string }>;
}

export interface BisectByRepairTaskOptions {
  programId: string;
  goodSha: string;
  badSha: string;
  taskSignature: string;
}

export async function bisect(
  programId: string,
  goodSha: string,
  badSha: string
): Promise<BisectResult> {
  logger.info('Starting bisect', { programId, goodSha, badSha });

  const originalSha = execSync('git rev-parse HEAD', {
    cwd: process.cwd(),
    encoding: 'utf-8',
  }).trim();
  const testedCommits: BisectResult['testedCommits'] = [];

  try {
    execSync(`git bisect start ${badSha} ${goodSha}`, { cwd: process.cwd(), stdio: 'pipe' });

    const baselineDigest = (await runProgramInCommit(programId, goodSha)).eventDigest;

    while (true) {
      const currentSha = execSync('git rev-parse HEAD', {
        cwd: process.cwd(),
        encoding: 'utf-8',
      }).trim();
      logger.info('Bisect testing', { sha: currentSha });

      const { eventDigest } = await runProgramInCommit(programId, currentSha);
      const match = eventDigest === baselineDigest;

      testedCommits.push({ sha: currentSha, eventDigest, match });
      execSync(match ? 'git bisect good' : 'git bisect bad', { cwd: process.cwd(), stdio: 'pipe' });

      const log = execSync('git bisect log', { cwd: process.cwd(), encoding: 'utf-8' });
      if (log.includes('first bad commit')) {
        const badCommit = execSync('git rev-parse $(git bisect bad)', {
          cwd: process.cwd(),
          encoding: 'utf-8',
        }).trim();
        logger.info('Bisect found regression', { badCommit });
        return { badCommit, testedCommits };
      }

      if (testedCommits.length > 50) {
        logger.warn('Bisect max iterations reached');
        break;
      }
    }

    return { badCommit: '', testedCommits };
  } catch (error) {
    logger.error('Bisect failed', error instanceof Error ? error : new Error(String(error)));
    throw error;
  } finally {
    try {
      execSync('git bisect reset', { cwd: process.cwd(), stdio: 'pipe' });
      execSync(`git checkout ${originalSha}`, { cwd: process.cwd(), stdio: 'pipe' });
    } catch {}
  }
}

/**
 * Bisect using repair task signature as the signal.
 * Finds the commit where a specific repair task signature first appeared or was resolved.
 */
export async function bisectByRepairTask(
  options: BisectByRepairTaskOptions
): Promise<BisectResult> {
  const { programId, goodSha, badSha, taskSignature } = options;
  logger.info('Starting bisect by repair task', { programId, goodSha, badSha, taskSignature });

  const originalSha = execSync('git rev-parse HEAD', {
    cwd: process.cwd(),
    encoding: 'utf-8',
  }).trim();
  const testedCommits: BisectResult['testedCommits'] = [];

  try {
    execSync(`git bisect start ${badSha} ${goodSha}`, { cwd: process.cwd(), stdio: 'pipe' });

    const baselineHasTask = await checkRepairTaskInCommit(goodSha, taskSignature);

    while (true) {
      const currentSha = execSync('git rev-parse HEAD', {
        cwd: process.cwd(),
        encoding: 'utf-8',
      }).trim();
      logger.info('Bisect testing', { sha: currentSha });

      const hasTask = await checkRepairTaskInCommit(currentSha, taskSignature);
      const match = hasTask === baselineHasTask;

      testedCommits.push({
        sha: currentSha,
        eventDigest: hasTask ? 'task-present' : 'task-absent',
        match,
        taskId: taskSignature,
      });
      execSync(match ? 'git bisect good' : 'git bisect bad', { cwd: process.cwd(), stdio: 'pipe' });

      const log = execSync('git bisect log', { cwd: process.cwd(), encoding: 'utf-8' });
      if (log.includes('first bad commit')) {
        const badCommit = execSync('git rev-parse $(git bisect bad)', {
          cwd: process.cwd(),
          encoding: 'utf-8',
        }).trim();
        logger.info('Bisect found regression by repair task', { badCommit, taskSignature });
        return { badCommit, testedCommits };
      }

      if (testedCommits.length > 50) {
        logger.warn('Bisect max iterations reached');
        break;
      }
    }

    return { badCommit: '', testedCommits };
  } catch (error) {
    logger.error(
      'Bisect by repair task failed',
      error instanceof Error ? error : new Error(String(error))
    );
    throw error;
  } finally {
    try {
      execSync('git bisect reset', { cwd: process.cwd(), stdio: 'pipe' });
      execSync(`git checkout ${originalSha}`, { cwd: process.cwd(), stdio: 'pipe' });
    } catch {}
  }
}

async function checkRepairTaskInCommit(sha: string, taskSignature: string): Promise<boolean> {
  execSync(`git checkout ${sha}`, { cwd: process.cwd(), stdio: 'pipe' });

  try {
    const tasksDir = join(Paths.repairTasks);
    const entries = await fs.readdir(tasksDir);
    for (const entry of entries) {
      if (entry.endsWith('.json')) {
        const content = await fs.readFile(join(tasksDir, entry), 'utf-8');
        const task = JSON.parse(content) as RepairTask;
        if (task.findings.some((finding) => finding.signature === taskSignature)) {
          return true;
        }
      }
    }
  } catch {
    // Directory doesn't exist or no tasks
  }

  return false;
}

/**
 * Replay a repair task at a specific commit to verify fix
 */
export async function replayRepairTask(
  taskId: string,
  targetSha: string
): Promise<{ success: boolean; verdictBefore: string; verdictAfter: string }> {
  logger.info('Replaying repair task', { taskId, targetSha });

  const originalSha = execSync('git rev-parse HEAD', {
    cwd: process.cwd(),
    encoding: 'utf-8',
  }).trim();

  try {
    execSync(`git checkout ${targetSha}`, { cwd: process.cwd(), stdio: 'pipe' });

    const taskPath = join(Paths.repairTasks, `${taskId}.json`);
    const taskContent = await fs.readFile(taskPath, 'utf-8');
    const task = JSON.parse(taskContent) as RepairTask;

    const program = await getObserveProgram(task.program.name as ScenarioProfile, task.seed);
    const result = await observeRun({ program, deps: { nar: null }, runReview: false });

    return {
      success: result.verdict.overall === 'pass',
      verdictBefore: task.findings.length > 0 ? 'fail' : 'pass',
      verdictAfter: result.verdict.overall,
    };
  } catch (error) {
    logger.error(
      'Replay repair task failed',
      error instanceof Error ? error : new Error(String(error))
    );
    return { success: false, verdictBefore: 'unknown', verdictAfter: 'error' };
  } finally {
    try {
      execSync(`git checkout ${originalSha}`, { cwd: process.cwd(), stdio: 'pipe' });
    } catch {}
  }
}

async function runProgramInCommit(
  programId: string,
  sha: string
): Promise<{ eventDigest: string }> {
  execSync(`git checkout ${sha}`, { cwd: process.cwd(), stdio: 'pipe' });
  const program = await getObserveProgram(programId as ScenarioProfile, 'bisect-seed');
  const result = await observeRun({ program, deps: { nar: null }, runReview: false });
  return { eventDigest: result.eventDigest };
}
