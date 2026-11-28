import { execSync } from 'node:child_process';
import { getLogger } from './logger.js';
import { observeRun } from './run.js';
import { getObserveProgram } from './programs.js';
import type { ScenarioProfile } from './programs.js';

const logger = getLogger('ObserveBisect');

export interface BisectResult {
  badCommit: string;
  testedCommits: Array<{ sha: string; eventDigest: string; match: boolean }>;
}

export async function bisect(programId: string, goodSha: string, badSha: string): Promise<BisectResult> {
  logger.info('Starting bisect', { programId, goodSha, badSha });

  const originalSha = execSync('git rev-parse HEAD', { cwd: process.cwd(), encoding: 'utf-8' }).trim();
  const testedCommits: BisectResult['testedCommits'] = [];

  try {
    execSync(`git bisect start ${badSha} ${goodSha}`, { cwd: process.cwd(), stdio: 'pipe' });

    const baselineResult = await runProgramInCommit(programId, goodSha);
    const baselineDigest = baselineResult.eventDigest;

    while (true) {
      const currentSha = execSync('git rev-parse HEAD', { cwd: process.cwd(), encoding: 'utf-8' }).trim();
      logger.info('Bisect testing', { sha: currentSha });

      const runResult = await runProgramInCommit(programId, currentSha);
      const match = runResult.eventDigest === baselineDigest;

      testedCommits.push({ sha: currentSha, eventDigest: runResult.eventDigest, match });

      execSync(match ? 'git bisect good' : 'git bisect bad', { cwd: process.cwd(), stdio: 'pipe' });

      const log = execSync('git bisect log', { cwd: process.cwd(), encoding: 'utf-8' });
      if (log.includes('first bad commit')) {
        const badCommit = execSync('git rev-parse $(git bisect bad)', { cwd: process.cwd(), encoding: 'utf-8' }).trim();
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
    } catch {
      // Ignore cleanup errors
    }
  }
}

async function runProgramInCommit(programId: string, sha: string): Promise<{ eventDigest: string; baselineDigest: string }> {
  execSync(`git checkout ${sha}`, { cwd: process.cwd(), stdio: 'pipe' });

  const program = await getObserveProgram(programId as ScenarioProfile, 'bisect-seed');
  const result = await observeRun({ program, deps: { nar: null }, runReview: false });

  return { eventDigest: result.eventDigest, baselineDigest: '' };
}