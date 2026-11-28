import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import { getLogger } from './logger.js';
import { replay } from '@senars/log/replay';
import { LogStore } from '@senars/log/store';
import type { CognitiveEvent } from '@senars/log/events';
import type { RepairTask, Manifest, Verdict, Finding, CheckResult } from './schema.js';
import { runChecks } from './checks.js';
import { reviewBundle } from './review.js';
import type { ObserveProgram } from './programs.js';
import { findBundle, readBundle, findFirstDivergentMark, writeBundle } from './bundle.js';
import { checkGraderGuard, evaluateAcceptance, buildDetails, rejected } from './verify-acceptance.js';
import type { VerifyResult } from './verify-acceptance.js';
export type { VerifyResult };

const logger = getLogger('ObserveVerify');

export async function verifyTask(taskPath: string, worktreePath: string): Promise<VerifyResult> {
  const startTime = Date.now();
  const task = JSON.parse(await fs.readFile(taskPath, 'utf-8')) as RepairTask;
  logger.info('Starting verification', { taskId: task.taskId, worktreePath });

  const graderGuard = await checkGraderGuard(task, worktreePath);
  if (!graderGuard.passed) return rejected(graderGuard.reason);

  const baselineBundleDir = findBundle(task.baselineRunId);
  if (!baselineBundleDir) return rejected('Baseline bundle not found');

  const data = await readBundle(baselineBundleDir);
  const manifest = data.manifest!;
  const { fromSeq, toSeq } = manifest;

  const events = await replayEvents(join(worktreePath, 'data', 'log'), fromSeq, toSeq);

  const newRunId = `verify_${Date.now()}`;
  const newBundleDir = join(worktreePath, '.cache', 'observations', newRunId);
  await fs.mkdir(newBundleDir, { recursive: true });

  await writeBundle({
    bundleDir: newBundleDir,
    manifest: { ...manifest, runId: newRunId, fromSeq, toSeq },
    marks: data.marks,
    frames: data.frames,
    events: events.map((e, i) => ({ seq: fromSeq + i, ts: Date.now(), event: e })),
  });

  const program = task.program as ObserveProgram;
  const [checks, verdict] = await Promise.all([
    runChecks(newBundleDir, program),
    reviewBundle(newBundleDir, program, await runChecks(newBundleDir, program)),
  ]);

  await writeBundle({ bundleDir: newBundleDir, verdict, checks });

  const criteria = evaluateAcceptance(task, verdict, checks);
  const duration = Date.now() - startTime;
  criteria.durationOk = duration <= task.acceptance.maxDurationMs;

  const accepted = Object.values(criteria.resolve).every((v) => v) && criteria.noNewFindings && criteria.checksPass && criteria.durationOk;

  const result: VerifyResult = {
    accepted,
    runId: newRunId,
    criteria,
    details: buildDetails(criteria, task, verdict),
    newVerdict: verdict,
    newChecks: checks,
    firstDivergentMark: findFirstDivergentMark(verdict.findings, manifest.marks),
  };

  await fs.writeFile(join(newBundleDir, 'verification.json'), JSON.stringify(result, null, 2));
  logger.info('Verification completed', { accepted, taskId: task.taskId, newRunId, duration });
  return result;
}

async function replayEvents(logDir: string, fromSeq: number, toSeq: number): Promise<CognitiveEvent[]> {
  const logStore = new LogStore({ dir: logDir });
  await logStore.open();
  try {
    const initialState = { events: [] as CognitiveEvent[] };
    const reducer = (state: { events: CognitiveEvent[] }, event: CognitiveEvent) => { state.events.push(event); return state; };
    const result = await replay(logStore, { initialState, reducer, fromSeq, toSeq });
    return result.state.events;
  } finally {
    await logStore.close();
  }
}