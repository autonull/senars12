import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import { getLogger } from './logger.js';
import type { PatchProposal, RepairTask } from './schema.js';
import { generateId } from './schema.js';

const logger = getLogger('ParameterLedger');

export interface ParameterEntry {
  entryId: string;
  timestamp: number;
  taskId: string;
  parameterPath: string;
  oldValue: unknown;
  newValue: unknown;
  rationale: string;
  qualityDelta?: number;
  verdictBefore?: string;
  verdictAfter?: string;
  promoted: boolean;
  promotedAt?: number;
}

export interface ParameterLedger {
  entries: ParameterEntry[];
  version: number;
}

const LEDGER_PATH = '.cache/observe/parameter-ledger.json';

export async function loadLedger(): Promise<ParameterLedger> {
  try {
    const content = await fs.readFile(LEDGER_PATH, 'utf-8');
    const ledger = JSON.parse(content) as ParameterLedger;
    logger.debug('Loaded parameter ledger', { entries: ledger.entries.length });
    return ledger;
  } catch {
    logger.info('No parameter ledger found, creating new');
    return { entries: [], version: 1 };
  }
}

export async function saveLedger(ledger: ParameterLedger): Promise<void> {
  await fs.mkdir(join(LEDGER_PATH, '..'), { recursive: true });
  await fs.writeFile(LEDGER_PATH, JSON.stringify(ledger, null, 2));
  logger.debug('Saved parameter ledger', { entries: ledger.entries.length });
}

export async function recordParameterChange(
  taskId: string,
  parameterPath: string,
  oldValue: unknown,
  newValue: unknown,
  rationale: string
): Promise<ParameterEntry> {
  const ledger = await loadLedger();
  const entry: ParameterEntry = {
    entryId: generateId(),
    timestamp: Date.now(),
    taskId,
    parameterPath,
    oldValue,
    newValue,
    rationale,
    promoted: false,
  };
  ledger.entries.push(entry);
  await saveLedger(ledger);
  logger.info('Recorded parameter change', { taskId, parameterPath, oldValue, newValue });
  return entry;
}

export async function updateEntryQuality(
  entryId: string,
  qualityDelta: number,
  verdictBefore: string,
  verdictAfter: string
): Promise<void> {
  const ledger = await loadLedger();
  const entry = ledger.entries.find((e) => e.entryId === entryId);
  if (entry) {
    entry.qualityDelta = qualityDelta;
    entry.verdictBefore = verdictBefore;
    entry.verdictAfter = verdictAfter;
    await saveLedger(ledger);
    logger.info('Updated entry quality', { entryId, qualityDelta, verdictBefore, verdictAfter });
  }
}

export async function markEntryPromoted(entryId: string): Promise<void> {
  const ledger = await loadLedger();
  const entry = ledger.entries.find((e) => e.entryId === entryId);
  if (entry) {
    entry.promoted = true;
    entry.promotedAt = Date.now();
    await saveLedger(ledger);
    logger.info('Marked entry promoted', { entryId });
  }
}

export async function getParameterHistory(parameterPath: string): Promise<ParameterEntry[]> {
  const ledger = await loadLedger();
  return ledger.entries
    .filter((e) => e.parameterPath === parameterPath)
    .sort((a, b) => a.timestamp - b.timestamp);
}

export async function getTaskParameters(taskId: string): Promise<ParameterEntry[]> {
  const ledger = await loadLedger();
  return ledger.entries.filter((e) => e.taskId === taskId);
}

export async function computeParameterGradients(
  parameterPath: string
): Promise<{ gradient: number; samples: number }> {
  const history = await getParameterHistory(parameterPath);
  if (history.length < 2) return { gradient: 0, samples: 0 };

  let totalDelta = 0;
  let validSamples = 0;

  for (let i = 1; i < history.length; i++) {
    const prev = history[i - 1]!;
    const curr = history[i]!;
    if (
      typeof prev.newValue === 'number' &&
      typeof curr.newValue === 'number' &&
      curr.qualityDelta !== undefined
    ) {
      const valueDelta = curr.newValue - prev.newValue;
      totalDelta += curr.qualityDelta / (Math.abs(valueDelta) || 1);
      validSamples++;
    }
  }

  return { gradient: validSamples > 0 ? totalDelta / validSamples : 0, samples: validSamples };
}

export async function suggestOptimalValue(
  parameterPath: string,
  currentValue: number
): Promise<number | null> {
  const { gradient, samples } = await computeParameterGradients(parameterPath);
  if (samples < 3 || Math.abs(gradient) < 0.01) return null;

  const stepSize = Math.max(1, Math.abs(currentValue * 0.1));
  const direction = gradient > 0 ? 1 : -1;
  return Math.round(currentValue + direction * stepSize);
}

/**
 * RLFP (Reinforcement Learning from Program Feedback) Learner
 * Uses parameter ledger to optimize cognitive parameters
 */
export class RLFPLearner {
  #learningRate = 0.1;
  #explorationRate = 0.1;

  async learnFromRepairTask(task: RepairTask): Promise<PatchProposal[]> {
    const logger = getLogger('RLFPLearner');
    logger.info('Learning from repair task', { taskId: task.taskId });

    const proposals: PatchProposal[] = [];

    for (const finding of task.findings) {
      if (!finding.repairHint) continue;

      const parameterPath = this.#extractParameterPath(finding.signature);
      if (!parameterPath) continue;

      const history = await getParameterHistory(parameterPath);
      const currentValue = this.#getCurrentValue(parameterPath, task.program);

      const optimalValue = await suggestOptimalValue(parameterPath, currentValue as number);
      if (optimalValue !== null && optimalValue !== currentValue) {
        const patch = await this.#createParameterPatch(
          parameterPath,
          currentValue,
          optimalValue,
          task,
          finding
        );
        if (patch) proposals.push(patch);
      }
    }

    return proposals;
  }

  #extractParameterPath(signature: string): string | null {
    const parts = signature.split(':');
    if (parts.length < 3) return null;
    const expectationId = parts[2];
    return `programs.json.${expectationId}`;
  }

  #getCurrentValue(parameterPath: string, program: any): unknown {
    if (parameterPath.includes('contradiction_detected_within')) {
      const inject = program.inject.find((e: any) => e.type === 'belief_stream');
      return inject?.interval ?? 10;
    }
    if (parameterPath.includes('response_latency_p95')) {
      const pressure = program.inject.find((e: any) => e.type === 'resource_pressure');
      return pressure?.maxDerivationsPerStep ?? 50;
    }
    if (parameterPath.includes('min_derivations')) {
      const inject = program.inject.find((e: any) => e.type === 'belief_stream');
      return inject?.interval ?? 10;
    }
    return 0;
  }

  async #createParameterPatch(
    parameterPath: string,
    oldValue: unknown,
    newValue: unknown,
    task: RepairTask,
    finding: any
  ): Promise<PatchProposal | null> {
    const baseCommit = task.baselineGitSha;
    const timestamp = Date.now();
    const proposalId = generateId();

    return {
      proposalId,
      patchRef: `rlfp-${parameterPath}-${proposalId}`,
      baseCommit,
      patchDiff: this.#generateParameterDiff(parameterPath, oldValue, newValue),
      ciResults: { test: false, typecheck: false, lint: false, durationMs: 0 },
      riskSelfAssessment: 'LOW',
      affectedComponents: ['cognitive-params'],
      affectedFiles: ['observe/programs.json'],
      linesAdded: 1,
      linesRemoved: 1,
      rationale: `RLFP optimization: ${finding.claim}. Gradient suggests ${newValue} (was ${oldValue})`,
      timestamp,
      agentSignature: 'rlfp-learner',
      correlationId: task.taskId,
    };
  }

  #generateParameterDiff(parameterPath: string, oldValue: unknown, newValue: unknown): string {
    return `--- a/observe/programs.json\n+++ b/observe/programs.json\n@@ -1,0 +1 @@\n-  "${parameterPath}": ${JSON.stringify(oldValue)},\n+  "${parameterPath}": ${JSON.stringify(newValue)},`;
  }

  setLearningRate(rate: number): void {
    this.#learningRate = rate;
  }

  setExplorationRate(rate: number): void {
    this.#explorationRate = rate;
  }
}

export const rlfpLearner = new RLFPLearner();
