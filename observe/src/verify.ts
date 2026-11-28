import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import { getLogger } from './logger.js';
import { execSync } from 'node:child_process';
import { replay } from '@senars/log/replay';
import { LogStore } from '@senars/log/store';
import type { CognitiveEvent } from '@senars/log/events';
import { PatchRiskClassifier } from '@senars/governance/pipeline';
import type { RepairTask, Manifest, Verdict, Finding, CheckResult } from './schema.js';
import { runChecks } from './checks.js';
import { reviewBundle } from './review.js';
import type { ObserveProgram } from './programs.js';
import { findBundle, readBundle, findFirstDivergentMark, writeBundle, hashContent } from './bundle.js';
import type { PatchProposal, RiskLevel } from '@senars/schemas/governance';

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

  const task = await readJSON<RepairTask>(taskPath);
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

async function checkGraderGuard(task: RepairTask, worktreePath: string): Promise<{ passed: boolean; reason: string }> {
  try {
    const diffOutput = execSync(`git diff ${task.baselineGitSha} -- ${task.doNotEdit.join(' ')}`, { cwd: worktreePath, encoding: 'utf-8' }).trim();
    if (diffOutput) return { passed: false, reason: `Grader files modified: ${task.doNotEdit.join(', ')}` };

    const assessment = new PatchRiskClassifier().classify(makeRiskPatch(task.doNotEdit));
    if (assessment.risk === 'HIGH') {
      return { passed: false, reason: `PatchRiskClassifier: HIGH risk on grader files (${assessment.factors.map((f: { factor: string }) => f.factor).join(', ')})` };
    }
    return { passed: true, reason: 'Grader guard passed' };
  } catch (error) {
    return { passed: false, reason: `Grader guard check failed: ${error instanceof Error ? error.message : String(error)}` };
  }
}

function makeRiskPatch(affectedFiles: string[]): PatchProposal {
  return {
    proposalId: `risk-check-${Date.now()}`,
    patchRef: '',
    baseCommit: '',
    patchDiff: '',
    ciResults: { test: true, typecheck: true, lint: true, durationMs: 0 },
    riskSelfAssessment: 'LOW' as RiskLevel,
    affectedComponents: [],
    affectedFiles,
    linesAdded: 0,
    linesRemoved: 0,
    rationale: 'Grader guard risk classification',
    timestamp: Date.now(),
    agentSignature: 'observe-verify',
  };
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

function evaluateAcceptance(task: RepairTask, verdict: Verdict, checks: CheckResult[]): VerifyResult['criteria'] {
  const baselineSignatures = new Set(task.acceptance.resolve);
  const newFindingSignatures = new Set(verdict.findings.map((f) => f.signature));
  const newCheckIds = new Set(checks.filter((c) => !c.passed).map((c) => c.checkId));

  const resolve: Record<string, boolean> = {};
  for (const sig of baselineSignatures) resolve[sig] = !newFindingSignatures.has(sig) && !newCheckIds.has(sig);

  const noNewFindings = !verdict.findings.some((f) => f.severity === 'warn' || f.severity === 'fail') &&
    !(newFindingSignatures.size > baselineSignatures.size);

  return { resolve, noNewFindings, checksPass: checks.every((c) => c.passed), durationOk: true };
}

function buildDetails(criteria: VerifyResult['criteria'], task: RepairTask, verdict: Verdict): string[] {
  const details: string[] = [];
  for (const [sig, resolved] of Object.entries(criteria.resolve)) {
    details.push(`${resolved ? '✅' : '❌'} Resolve ${sig}: ${resolved ? 'cleared' : 'still present'}`);
  }
  details.push(`${criteria.noNewFindings ? '✅' : '❌'} No new findings ≥ warn: ${criteria.noNewFindings}`);
  details.push(`${criteria.checksPass ? '✅' : '❌'} All checks pass: ${criteria.checksPass}`);
  details.push(`${criteria.durationOk ? '✅' : '❌'} Duration within cap: ${criteria.durationOk}`);

  if (!criteria.noNewFindings) {
    for (const finding of verdict.findings) {
      if ((finding.severity === 'warn' || finding.severity === 'fail') && !task.acceptance.resolve.includes(finding.signature)) {
        details.push(`  New finding: ${finding.signature} (${finding.severity}) - ${finding.claim}`);
      }
    }
  }
  return details;
}

function rejected(reason: string): VerifyResult {
  return { accepted: false, runId: '', criteria: { resolve: {}, noNewFindings: false, checksPass: false, durationOk: true }, details: [reason] };
}

async function readJSON<T>(path: string): Promise<T> {
  return JSON.parse(await fs.readFile(path, 'utf-8'));
}