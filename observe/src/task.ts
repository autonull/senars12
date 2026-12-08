import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import { governanceArtifactRegistry } from './governance-registry.js';
import { findFirstDivergentMark, hashContent } from './bundle.js';
import { getLogger } from './logger.js';
import type { ObserveProgram } from './programs.js';
import { generateRepairPatches } from './repair-gen.js';
import type { CheckResult, EvidenceRef, Finding, Manifest, RepairTask, Verdict } from './schema.js';
import { generateId } from './schema.js';
import { classifyRisk, deriveDoNotEdit, makeRiskPatch } from './task-guardrails.js';

const logger = getLogger('ObserveTask');
const SELF_IMPROVEMENT_TASK_KIND_CONST = 'self-improvement-task' as const;

export async function emitTask(
  bundleDir: string,
  manifest: Manifest,
  verdict: Verdict,
  checks: CheckResult[]
): Promise<string> {
  const program = manifest.program as ObserveProgram;
  const taskId = generateId();

  const signatures = verdict.findings.map((f) => f.signature);
  const checkIds = checks.filter((c) => !c.passed).map((c) => c.checkId);

  const existingTask = findExistingTask(signatures, checkIds);
  if (existingTask) {
    logger.info('Task deduplicated', { existingTask: existingTask.taskId, newTask: taskId });
    return existingTask.taskId;
  }

  const doNotEdit = deriveDoNotEdit(program);
  const riskTier = classifyRisk(doNotEdit);

  const task: RepairTask = {
    taskId,
    baselineRunId: manifest.runId,
    baselineGitSha: manifest.gitSha,
    program,
    seed: manifest.seed,
    lane: manifest.lane,
    repro: `senars observe run --program ${program.name}`,
    findings: verdict.findings,
    checks,
    evidenceIndex: buildEvidenceIndex(verdict.findings),
    firstDivergentMark: findFirstDivergentMark(verdict.findings, manifest.marks),
    hint: {
      owner: verdict.findings[0]?.owner,
      hypothesis: verdict.findings[0]?.repairHint,
    },
    acceptance: {
      resolve: [...signatures, ...checkIds],
      noNewFindingsAtOrAbove: 'warn',
      checksMustPass: true,
      maxDurationMs: 120_000,
    },
    doNotEdit,
    riskTier,
    status: 'open',
  };

  // Generate repair patches immediately
  const patches = await generateRepairPatches(task);
  if (patches.length > 0) {
    task.suggestedPatches = patches;
    logger.info('Generated repair patches with task', { taskId, patchCount: patches.length });
  }

  const taskPath = join(bundleDir, 'repair-task.json');
  await fs.writeFile(taskPath, JSON.stringify(task, null, 2));
  await registerGovernanceArtifact(task);

  logger.info('Repair task emitted', {
    taskId,
    taskPath,
    riskTier,
    signatures: signatures.length,
    checkIds: checkIds.length,
  });
  return taskPath;
}

function findExistingTask(signatures: string[], checkIds: string[]): RepairTask | null {
  const artifacts = governanceArtifactRegistry.getByKind(SELF_IMPROVEMENT_TASK_KIND_CONST as any);
  for (const artifact of artifacts) {
    const task = artifact.content as RepairTask;
    const taskSignatures = task.acceptance.resolve;
    if (
      signatures.some((s) => taskSignatures.includes(s)) ||
      checkIds.some((c) => taskSignatures.includes(c))
    )
      return task;
  }
  return null;
}

function buildEvidenceIndex(findings: Finding[]): Record<string, EvidenceRef[]> {
  return Object.fromEntries(findings.map((f) => [f.signature, f.evidence]));
}

async function registerGovernanceArtifact(task: RepairTask): Promise<void> {
  const artifact = {
    artifactId: task.taskId,
    kind: SELF_IMPROVEMENT_TASK_KIND_CONST,
    content: task,
    version: 1,
    createdAt: Date.now(),
    createdBy: 'observe-runner' as const,
    immutableByAgent: true,
    contentHash: '',
    derivationChain: [],
  };
  artifact.contentHash = hashContent(JSON.stringify(task));
  governanceArtifactRegistry.register(artifact as any);
}

export {
  classifyRisk,
  deriveDoNotEdit,
  GUARDRAIL_FILES,
  makeRiskPatch,
} from './task-guardrails.js';
export { SELF_IMPROVEMENT_TASK_KIND_CONST as SELF_IMPROVEMENT_TASK_KIND };

/**
 * Read a repair task from a bundle directory
 */
export async function readRepairTask(runId: string): Promise<RepairTask> {
  const { findBundle } = await import('./bundle.js');
  const fs = await import('node:fs/promises');
  const { join } = await import('node:path');

  const bundleDir = findBundle(runId);
  if (!bundleDir) {
    throw new Error(`Bundle not found for runId: ${runId}`);
  }

  const taskPath = join(bundleDir, 'repair-task.json');
  const content = await fs.readFile(taskPath, 'utf-8');
  return JSON.parse(content) as RepairTask;
}
