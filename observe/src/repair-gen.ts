import { promises as fs } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getLogger } from './logger.js';
import type { Finding, ObserveProgram, PatchProposal, RepairTask } from './schema.js';
import { generateId } from './schema.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const logger = getLogger('RepairGen');

/**
 * Generate repair patches from finding signatures.
 * Maps finding signatures to minimal code/config changes.
 */
export async function generateRepairPatches(task: RepairTask): Promise<PatchProposal[]> {
  const patches: PatchProposal[] = [];

  for (const finding of task.findings) {
    const patch = await generatePatchForFinding(finding, task);
    if (patch) patches.push(patch);
  }

  logger.info('Generated repair patches', { taskId: task.taskId, count: patches.length });
  return patches;
}

async function generatePatchForFinding(
  finding: Finding,
  task: RepairTask
): Promise<PatchProposal | null> {
  const signature = finding.signature;
  const program = task.program as ObserveProgram;

  // Parse signature: "kind:checkType:expectationId"
  const parts = signature.split(':');
  if (parts.length < 2) return null;

  const findingKind = parts[0];
  const checkType = parts[1] ?? '';
  const expectationId = parts.slice(2).join(':');

  switch (findingKind) {
    case 'unmet-expectation':
      return generateValidatorPatch(checkType, expectationId, finding, program, task);
    case 'wrong-output':
      return generateLiteralOrBudgetPatch(checkType, expectationId, finding, program, task);
    case 'stalled':
      return generateStallPatch(expectationId, finding, program, task);
    case 'broken-ui':
      return generateUIPatch(expectationId, finding, program, task);
    default:
      logger.warn('Unknown finding kind for patch generation', { signature });
      return null;
  }
}

function generateValidatorPatch(
  checkType: string,
  expectationId: string,
  finding: Finding,
  program: ObserveProgram,
  task: RepairTask
): PatchProposal | null {
  const baseCommit = task.baselineGitSha;
  const timestamp = Date.now();
  const proposalId = generateId();

  switch (expectationId) {
    case 'contradiction_detected_within': {
      // Increase injection interval for belief streams to reduce contradiction pressure
      const injectConfig = program.inject.find(
        (e) => e.type === 'belief_stream' && typeof e.interval === 'number'
      );
      if (!injectConfig || typeof injectConfig.interval !== 'number') return null;

      const currentInterval = injectConfig.interval;
      const newInterval = currentInterval * 2; // Double the interval

      const patchDiff = generateProgramsJsonPatch(program.name, 'inject', injectConfig, {
        interval: newInterval,
      });

      return {
        proposalId,
        patchRef: `fix-${expectationId}-${proposalId}`,
        baseCommit,
        patchDiff,
        ciResults: { test: false, typecheck: false, lint: false, durationMs: 0 },
        riskSelfAssessment: 'LOW',
        affectedComponents: ['cognitive-params'],
        affectedFiles: ['observe/programs.json'],
        linesAdded: 1,
        linesRemoved: 1,
        rationale: `Increase belief stream injection interval from ${currentInterval} to ${newInterval} to reduce contradiction detection time. Hypothesis: ${finding.claim}`,
        timestamp,
        agentSignature: 'repair-generator',
        correlationId: task.taskId,
      };
    }

    case 'response_latency_p95': {
      // Reduce maxDerivationsPerStep for resource_pressure
      const pressureConfig = program.inject.find((e) => e.type === 'resource_pressure');
      if (!pressureConfig) return null;

      const currentMax = pressureConfig.maxDerivationsPerStep ?? 50;
      const newMax = Math.max(10, Math.floor(currentMax * 0.7)); // Reduce by 30%

      const patchDiff = generateProgramsJsonPatch(program.name, 'inject', pressureConfig, {
        maxDerivationsPerStep: newMax,
      });

      return {
        proposalId,
        patchRef: `fix-${expectationId}-${proposalId}`,
        baseCommit,
        patchDiff,
        ciResults: { test: false, typecheck: false, lint: false, durationMs: 0 },
        riskSelfAssessment: 'LOW',
        affectedComponents: ['cognitive-params'],
        affectedFiles: ['observe/programs.json'],
        linesAdded: 1,
        linesRemoved: 1,
        rationale: `Reduce maxDerivationsPerStep from ${currentMax} to ${newMax} to improve latency. Hypothesis: ${finding.claim}`,
        timestamp,
        agentSignature: 'repair-generator',
        correlationId: task.taskId,
      };
    }

    case 'min_derivations': {
      // Increase belief stream frequency or add more streams
      const injectConfig = program.inject.find(
        (e) => e.type === 'belief_stream' && typeof e.interval === 'number'
      );
      if (!injectConfig || typeof injectConfig.interval !== 'number') return null;

      const currentInterval = injectConfig.interval;
      const newInterval = Math.max(1, Math.floor(currentInterval * 0.5)); // Halve interval (more frequent)

      const patchDiff = generateProgramsJsonPatch(program.name, 'inject', injectConfig, {
        interval: newInterval,
      });

      return {
        proposalId,
        patchRef: `fix-${expectationId}-${proposalId}`,
        baseCommit,
        patchDiff,
        ciResults: { test: false, typecheck: false, lint: false, durationMs: 0 },
        riskSelfAssessment: 'LOW',
        affectedComponents: ['cognitive-params'],
        affectedFiles: ['observe/programs.json'],
        linesAdded: 1,
        linesRemoved: 1,
        rationale: `Increase belief stream frequency (interval ${currentInterval} -> ${newInterval}) to generate more derivations. Hypothesis: ${finding.claim}`,
        timestamp,
        agentSignature: 'repair-generator',
        correlationId: task.taskId,
      };
    }

    case 'specific_belief_derived': {
      // Add a question to trigger the specific belief
      const targetBelief = finding.claim.includes('Missing ')
        ? finding.claim.split('Missing ')[1]
        : '';
      if (!targetBelief) return null;

      const patchDiff = generateAddQuestionPatch(program.name, targetBelief);

      return {
        proposalId,
        patchRef: `fix-${expectationId}-${proposalId}`,
        baseCommit,
        patchDiff,
        ciResults: { test: false, typecheck: false, lint: false, durationMs: 0 },
        riskSelfAssessment: 'LOW',
        affectedComponents: ['cognitive-params'],
        affectedFiles: ['observe/programs.json'],
        linesAdded: 3,
        linesRemoved: 0,
        rationale: `Add question to trigger derivation of ${targetBelief}. Hypothesis: ${finding.claim}`,
        timestamp,
        agentSignature: 'repair-generator',
        correlationId: task.taskId,
      };
    }

    default:
      return null;
  }
}

function generateLiteralOrBudgetPatch(
  checkType: string,
  expectationId: string,
  finding: Finding,
  program: ObserveProgram,
  task: RepairTask
): PatchProposal | null {
  const baseCommit = task.baselineGitSha;
  const timestamp = Date.now();
  const proposalId = generateId();

  if (expectationId === 'problematic_literals') {
    // This is a code issue, not config - would need codemod
    return null;
  }

  if (expectationId === 'budget_storm') {
    // Increase budget limits
    return {
      proposalId,
      patchRef: `fix-${expectationId}-${proposalId}`,
      baseCommit,
      patchDiff: generateBudgetPatch(),
      ciResults: { test: false, typecheck: false, lint: false, durationMs: 0 },
      riskSelfAssessment: 'MEDIUM',
      affectedComponents: ['kernel-gates'],
      affectedFiles: ['src/config/complexity-budget.json'],
      linesAdded: 2,
      linesRemoved: 2,
      rationale: `Adjust budget limits to prevent budget storm. Hypothesis: ${finding.claim}`,
      timestamp,
      agentSignature: 'repair-generator',
      correlationId: task.taskId,
    };
  }

  return null;
}

function generateStallPatch(
  expectationId: string,
  finding: Finding,
  program: ObserveProgram,
  task: RepairTask
): PatchProposal | null {
  const baseCommit = task.baselineGitSha;
  const timestamp = Date.now();
  const proposalId = generateId();

  if (expectationId === 'event_gap') {
    // Add resource pressure to prevent stalls
    return {
      proposalId,
      patchRef: `fix-${expectationId}-${proposalId}`,
      baseCommit,
      patchDiff: generateResourcePressurePatch(program.name),
      ciResults: { test: false, typecheck: false, lint: false, durationMs: 0 },
      riskSelfAssessment: 'LOW',
      affectedComponents: ['cognitive-params'],
      affectedFiles: ['observe/programs.json'],
      linesAdded: 3,
      linesRemoved: 0,
      rationale: `Add resource pressure to prevent event gaps. Hypothesis: ${finding.claim}`,
      timestamp,
      agentSignature: 'repair-generator',
      correlationId: task.taskId,
    };
  }

  return null;
}

function generateUIPatch(
  expectationId: string,
  finding: Finding,
  program: ObserveProgram,
  task: RepairTask
): PatchProposal | null {
  // UI patches are typically code changes, not config
  return null;
}

function generateProgramsJsonPatch(
  programName: string,
  injectType: string,
  targetConfig: any,
  changes: Record<string, any>
): string {
  const configPath = 'observe/programs.json';
  const lines: string[] = [];

  lines.push(`--- a/${configPath}`);
  lines.push(`+++ b/${configPath}`);

  // This is a simplified diff - in reality we'd parse the JSON and modify it
  const keys = Object.keys(changes);
  if (keys.length === 0) return '';
  const key = keys[0]!;
  const oldValue = targetConfig[key];
  const newValue = changes[key];

  lines.push(`@@ -1,0 +1 @@`);
  lines.push(`-  "${key}": ${JSON.stringify(oldValue)},`);
  lines.push(`+  "${key}": ${JSON.stringify(newValue)},`);

  return lines.join('\n');
}

function generateAddQuestionPatch(programName: string, targetBelief: string): string {
  const configPath = 'observe/programs.json';
  const lines: string[] = [];

  lines.push(`--- a/${configPath}`);
  lines.push(`+++ b/${configPath}`);
  lines.push(`@@ -1,0 +1,3 @@`);
  lines.push(`+  {`);
  lines.push(`+    "type": "question",`);
  lines.push(`+    "pattern": "(${targetBelief})?",`);
  lines.push(`+    "interval": 20`);
  lines.push(`+  },`);

  return lines.join('\n');
}

function generateBudgetPatch(): string {
  const configPath = 'src/config/complexity-budget.json';
  const lines: string[] = [];

  lines.push(`--- a/${configPath}`);
  lines.push(`+++ b/${configPath}`);
  lines.push(`@@ -1,0 +1,2 @@`);
  lines.push(`-  "maxDerivationsPerCycle": 1000`);
  lines.push(`+  "maxDerivationsPerCycle": 2000`);

  return lines.join('\n');
}

function generateResourcePressurePatch(programName: string): string {
  const configPath = 'observe/programs.json';
  const lines: string[] = [];

  lines.push(`--- a/${configPath}`);
  lines.push(`+++ b/${configPath}`);
  lines.push(`@@ -1,0 +1,3 @@`);
  lines.push(`+  {`);
  lines.push(`+    "type": "resource_pressure",`);
  lines.push(`+    "maxDerivationsPerStep": 50`);
  lines.push(`+  },`);

  return lines.join('\n');
}

/**
 * Apply generated patches to a RepairTask
 */
export async function applyPatchesToTask(
  taskPath: string,
  patches: PatchProposal[]
): Promise<void> {
  const taskContent = await fs.readFile(taskPath, 'utf-8');
  const task = JSON.parse(taskContent) as RepairTask;
  task.suggestedPatches = patches;
  await fs.writeFile(taskPath, JSON.stringify(task, null, 2));
}
