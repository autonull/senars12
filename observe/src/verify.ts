import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import { replay } from '@senars/log/replay';
import { LogStore } from '@senars/log/store';
import type { CognitiveEvent } from '@senars/schemas/cognitive-events';
import {
  findBundle,
  findFirstDivergentMark,
  readBundle,
  readBundleVerified,
  writeBundle,
} from './bundle.js';
import { runChecks } from './checks.js';
import { getLogger } from './logger.js';
import type { ObserveProgram } from './programs.js';
import { reviewBundle } from './review.js';
import type { CheckResult, Finding, Manifest, RepairTask, Verdict } from './schema.js';
import { checkGraderGuard } from './task-guardrails.js';

const logger = getLogger('ObserveVerify');

export interface VerifyResult {
  accepted: boolean;
  runId: string;
  criteria: {
    resolve: Record<string, boolean>;
    noNewFindings: boolean;
    checksPass: boolean;
    durationOk: boolean;
  };
  details: string[];
  newVerdict?: Verdict;
  newChecks?: CheckResult[];
  firstDivergentMark?: string;
}

export async function verifyTask(taskPath: string, worktreePath: string): Promise<VerifyResult> {
  const startTime = Date.now();
  const task = JSON.parse(await fs.readFile(taskPath, 'utf-8')) as RepairTask;
  logger.info('Starting verification', { taskId: task.taskId, worktreePath });

  const graderGuard = await checkGraderGuard(task.doNotEdit, worktreePath, 'observe-verify');
  if (!graderGuard.passed) return rejected(graderGuard.reason);

  const baselineBundleDir = findBundle(task.baselineRunId);
  if (!baselineBundleDir) return rejected('Baseline bundle not found');

  // Verify baseline bundle integrity before using it (DI1-DI4)
  const { manifest, marks, frames } = await readBundleVerified(baselineBundleDir, {
    verifyChecksums: true,
    verifySequenceGaps: true,
    verifyManifestImmutability: true,
    verifyGovernanceChain: true,
  });
  const events = await replayEvents(
    join(worktreePath, 'data', 'log'),
    manifest!.fromSeq,
    manifest!.toSeq
  );

  const newRunId = `verify_${Date.now()}`;
  const newBundleDir = join(worktreePath, '.cache', 'observations', newRunId);
  await fs.mkdir(newBundleDir, { recursive: true });

  await writeBundle({
    bundleDir: newBundleDir,
    manifest: { ...manifest!, runId: newRunId },
    marks,
    frames,
    events: events.map((e, i) => ({ seq: manifest!.fromSeq + i, ts: Date.now(), event: e })),
  });

  const program = task.program as ObserveProgram;
  const newChecks = await runChecks(newBundleDir, program);
  const verdict = await reviewBundle(newBundleDir, program, newChecks);

  await writeBundle({ bundleDir: newBundleDir, verdict, checks: newChecks });

  const criteria = evaluateAcceptance(task, verdict, newChecks);
  criteria.durationOk = Date.now() - startTime <= task.acceptance.maxDurationMs;

  const accepted =
    Object.values(criteria.resolve).every((v) => v) &&
    criteria.noNewFindings &&
    criteria.checksPass &&
    criteria.durationOk;

  const result: VerifyResult = {
    accepted,
    runId: newRunId,
    criteria,
    details: buildDetails(criteria, task, verdict),
    newVerdict: verdict,
    newChecks,
    firstDivergentMark: findFirstDivergentMark(verdict.findings, manifest!.marks),
  };

  await fs.writeFile(join(newBundleDir, 'verification.json'), JSON.stringify(result, null, 2));
  logger.info('Verification completed', {
    accepted,
    taskId: task.taskId,
    newRunId,
    duration: Date.now() - startTime,
  });
  return result;
}

async function replayEvents(
  logDir: string,
  fromSeq: number,
  toSeq: number
): Promise<CognitiveEvent[]> {
  const logStore = new LogStore({ dir: logDir });
  await logStore.open();
  try {
    const initialState = { events: [] as CognitiveEvent[] };
    const reducer = (state: { events: CognitiveEvent[] }, event: CognitiveEvent) => {
      state.events.push(event);
      return state;
    };
    const result = await replay(logStore, { initialState, reducer, fromSeq, toSeq });
    return result.state.events;
  } finally {
    await logStore.close();
  }
}

function evaluateAcceptance(
  task: RepairTask,
  verdict: Verdict,
  checks: CheckResult[]
): VerifyResult['criteria'] {
  const baseline = new Set(task.acceptance.resolve);
  const newFindings = new Set(verdict.findings.map((f) => f.signature));
  const newChecks = new Set(checks.filter((c) => !c.passed).map((c) => c.checkId));

  const resolve: Record<string, boolean> = {};
  for (const sig of baseline) resolve[sig] = !newFindings.has(sig) && !newChecks.has(sig);

  const noNewFindings =
    !verdict.findings.some((f) => f.severity === 'warn' || f.severity === 'fail') &&
    newFindings.size <= baseline.size;

  return { resolve, noNewFindings, checksPass: checks.every((c) => c.passed), durationOk: true };
}

function buildDetails(
  criteria: VerifyResult['criteria'],
  task: RepairTask,
  verdict: Verdict
): string[] {
  const details = Object.entries(criteria.resolve).map(
    ([sig, resolved]) =>
      `${resolved ? '✅' : '❌'} Resolve ${sig}: ${resolved ? 'cleared' : 'still present'}`
  );
  details.push(
    `${criteria.noNewFindings ? '✅' : '❌'} No new findings ≥ warn: ${criteria.noNewFindings}`
  );
  details.push(`${criteria.checksPass ? '✅' : '❌'} All checks pass: ${criteria.checksPass}`);
  details.push(`${criteria.durationOk ? '✅' : '❌'} Duration within cap: ${criteria.durationOk}`);

  if (!criteria.noNewFindings) {
    for (const finding of verdict.findings)
      if (
        (finding.severity === 'warn' || finding.severity === 'fail') &&
        !task.acceptance.resolve.includes(finding.signature)
      )
        details.push(
          `  New finding: ${finding.signature} (${finding.severity}) - ${finding.claim}`
        );
  }
  return details;
}

function rejected(reason: string): VerifyResult {
  return {
    accepted: false,
    runId: '',
    criteria: { resolve: {}, noNewFindings: false, checksPass: false, durationOk: true },
    details: [reason],
  };
}
