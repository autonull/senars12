/**
 * Judgment Cascade Stages — Individual stage implementations.
 *
 * Each stage is a pure function that can be composed into the cascade.
 */

import { unitInterval } from '@senars/config/boundary';
import { SenarsError } from '@senars/errors/senars-error';
import { Truth, Truth as TruthOps } from '@senars/kernel/truth';
import { withTimeout as utilWithTimeout } from '@senars/util/async';
import { mapToRecord } from '@senars/util/collections';
import { errMsg } from '@senars/util/error';
import { createLogger } from '@senars/util/logger';
import { clamp01, flooredRatio, sigmoid } from '@senars/util/numeric';
import { z } from 'zod';
import { facultyEngine } from '../engine';
import type { FacultyInput, FacultyOutput } from '../specs';
import type {
  JudgmentCandidate,
  JudgmentContext,
  JudgmentStage,
  VetoRule,
  JudgmentCascadeConfig,
  FacultyResultSpec,
} from './types';
import { FACULTY_RESULT_SPECS, BUILTIN_VETO_RULES } from './config';
import { createLMGenerateObjectOracle } from '@senars/oracles/lm';
import type { LMOracleService } from '@senars/oracles/lm';
import type { IsotonicCalibrator } from '@senars/lm/system-one/calibration';
import type { JudgmentDataset } from '@senars/lm/system-one/distill';

const logger = createLogger({ scope: 'faculties:judgment:stages' });

/** Stage function type. */
export type StageFunction = (
  candidates: JudgmentCandidate[],
  context: JudgmentContext
) => Promise<JudgmentCandidate[]>;

/** Create a timeout wrapper. */
export function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return utilWithTimeout(promise, ms, () =>
    new SenarsError(`Stage timeout after ${ms}ms`, 'TIMEOUT')
  );
}

/** Stage 1: Generate candidates using faculties. */
export async function generateCandidates(
  _candidates: JudgmentCandidate[],
  context: JudgmentContext,
  config: JudgmentCascadeConfig,
  ids: { uuid: () => string },
  calibrationManager: any,
  telemetry: any,
  lmRubricOracle: any,
  learnedJudge: any,
  calibrators: Map<string, any>,
  distillationDataset: any,
  judgeECE: Map<string, any>,
  judgeDriftCycles: Map<string, number>,
  judgeDemoted: Map<string, boolean>,
  lastDemotionCycle: Map<string, number>,
  cycleNumber: number,
  stats: any
): Promise<JudgmentCandidate[]> {
  const candidates: JudgmentCandidate[] = [];
  const faculties = [
    'abduction',
    'inference',
    'analogy',
    'induction',
    'planning',
    'propose.action',
    'propose.hypothesis',
    'propose.repair',
    'propose.plan',
  ];

  for (const faculty of faculties) {
    try {
      const input: FacultyInput = {
        faculty: faculty as any,
        primary: context.situation as any,
        context: {
          confidenceThreshold: 0.3,
          maxResults: 3,
        },
        budget: 0.2,
      };

      const output = await facultyEngine.invoke(input);

      if (output.result && typeof output.result === 'object') {
        const facultyCandidates = extractCandidates(output, faculty, ids);
        candidates.push(...facultyCandidates);
      }
    } catch (error) {
      logger.warn(`Faculty ${faculty} failed during candidate generation:`, {
        error: errMsg(error),
      });
    }
  }

  for (const goal of context.goals.slice(0, 3)) {
    candidates.push({
      id: ids.uuid(),
      proposal: goal,
      sourceFaculty: 'goal',
      confidence: 0.7,
      evidence: [{ source: 'observation', description: 'Active goal', strength: 0.7 }],
      stageReached: 'candidates',
    });
  }

  return candidates
    .sort((a, b) => b.confidence - a.confidence)
    .slice(0, config.maxCandidates);
}

/** Extract candidates from faculty output. */
export function extractCandidates(
  output: FacultyOutput,
  faculty: string,
  ids: { uuid: () => string }
): JudgmentCandidate[] {
  const result = output.result as Record<string, unknown>;
  const spec = FACULTY_RESULT_SPECS.find((s) => Boolean(result[s.key]));
  if (!spec) return [];

  return (result[spec.key] as Array<Record<string, any>>).map((item) =>
    toCandidate(item, spec, faculty, output.confidence, ids)
  );
}

function toCandidate(
  item: Record<string, any>,
  spec: FacultyResultSpec,
  faculty: string,
  strength: number,
  ids: { uuid: () => string }
): JudgmentCandidate {
  return {
    id: ids.uuid(),
    proposal: spec.proposalOf(item),
    sourceFaculty: faculty,
    confidence: spec.confidenceOf(item),
    evidence: [
      {
        source: 'faculty',
        description: `${faculty} ${spec.describe}`,
        strength,
        producer: faculty,
      },
    ],
    stageReached: 'candidates',
  };
}

/** Stage 2: Symbolic veto (never learned) — hard rules that cannot be overridden. */
export async function symbolicVeto(
  candidates: JudgmentCandidate[],
  context: JudgmentContext,
  vetoRules: VetoRule[] = BUILTIN_VETO_RULES
): Promise<JudgmentCandidate[]> {
  for (const candidate of candidates) {
    candidate.stageReached = 'symbolic_veto';

    for (const rule of vetoRules.sort((a, b) => b.priority - a.priority)) {
      const { vetoed, reason } = rule.check(candidate, context);
      if (vetoed) {
        candidate.vetoed = true;
        candidate.vetoReason = reason;
        candidate.evidence.push({
          source: 'symbolic',
          description: `Veto: ${rule.name} - ${reason}`,
          strength: 1.0,
          producer: `veto.${rule.name}`,
        });
        break;
      }
    }
  }

  return candidates;
}

/** Stage 3: Evidence support — symbolic evidence from NAL/faculties. */
export async function evidenceSupport(
  candidates: JudgmentCandidate[],
  context: JudgmentContext,
  termContains: (big: any, small: any) => boolean,
  proposalTerm: (proposal: any) => any
): Promise<JudgmentCandidate[]> {
  for (const candidate of candidates) {
    candidate.stageReached = 'evidence_support';

    if (candidate.vetoed) continue;

    let support = 0;
    let evidenceCount = 0;

    // Goal alignment evidence
    for (const goal of context.goals) {
      if (alignsWith(candidate.proposal, goal, termContains, proposalTerm)) {
        support += 0.3;
        evidenceCount++;
        candidate.evidence.push({
          source: 'symbolic',
          description: `Aligns with goal: ${goal.term}`,
          strength: 0.8,
          producer: 'evidence.goal',
        });
      }
    }

    // Belief support evidence
    for (const belief of context.beliefs) {
      if (supports(candidate.proposal, belief, termContains, proposalTerm)) {
        support += 0.2;
        evidenceCount++;
        candidate.evidence.push({
          source: 'symbolic',
          description: `Supported by belief: ${belief.term}`,
          strength: 0.7,
          producer: 'evidence.belief',
        });
      }
    }

    // Existing evidence strength
    const existingStrength =
      candidate.evidence.reduce((sum, e) => sum + e.strength, 0) *
      flooredRatio(1, candidate.evidence.length);
    support = (support + existingStrength) / 2;

    candidate.evidenceSupport = clamp01(support);
    candidate.confidence = (candidate.confidence + candidate.evidenceSupport) / 2;
  }

  return candidates.sort((a, b) => (b.evidenceSupport ?? 0) - (a.evidenceSupport ?? 0));
}

/** Check if proposal aligns with goal (term-level). */
export function alignsWith(
  proposal: any,
  goal: any,
  termContains: (big: any, small: any) => boolean,
  proposalTerm: (proposal: any) => any
): boolean {
  const propTerm = proposalTerm(proposal);
  if (!propTerm) return false;
  return termContains(propTerm, goal.term) || termContains(goal.term, propTerm);
}

/** Check if belief supports proposal (term-level). */
export function supports(
  proposal: any,
  belief: any,
  termContains: (big: any, small: any) => boolean,
  proposalTerm: (proposal: any) => any
): boolean {
  const propTerm = proposalTerm(proposal);
  if (!propTerm) return false;
  return termContains(propTerm, belief.term) || termContains(belief.term, propTerm);
}

/** Stage 4: LM rubric judge (async, cached). */
export async function lmRubricJudge(
  candidates: JudgmentCandidate[],
  context: JudgmentContext,
  lmRubricOracle: any,
  distillationDataset: any,
  ids: { uuid: () => string },
  stats: any
): Promise<JudgmentCandidate[]> {
  if (!lmRubricOracle || candidates.length === 0) {
    return candidates;
  }

  stats.lmRubricCalls++;

  const rubricCriteria = context.rubricCriteria ?? [
    { name: 'relevance', description: 'How relevant is this to the situation?', weight: 1.0 },
    { name: 'feasibility', description: 'How feasible is this action?', weight: 1.0 },
    { name: 'risk', description: 'What is the risk level?', weight: 1.0 },
    { name: 'goal_alignment', description: 'How well does this align with goals?', weight: 1.0 },
  ];

  for (const candidate of candidates) {
    candidate.stageReached = 'lm_rubric';

    if (candidate.vetoed) continue;

    try {
      const prompt = buildRubricPrompt(candidate, context, rubricCriteria);
      const schema = buildRubricSchema(rubricCriteria);

      const result = await lmRubricOracle.call({
        operation: 'lm.generateObject',
        args: [prompt, schema],
        context: { candidateId: candidate.id, stage: 'lm_rubric' },
      });

      if (result.value && typeof result.value === 'object') {
        const rubricResult = result.value as Record<string, number>;
        candidate.rubricScores = rubricResult;
        const weightedSum = Object.entries(rubricResult).reduce((sum, [name, score]) => {
          const criterion = rubricCriteria.find((c) => c.name === name);
          return sum + score * (criterion?.weight ?? 1);
        }, 0);
        const totalWeight = rubricCriteria.reduce((sum, c) => sum + c.weight, 0);
        candidate.rubricOverall = weightedSum * flooredRatio(1, totalWeight);
        candidate.confidence = (candidate.confidence + candidate.rubricOverall) / 2;

        candidate.evidence.push({
          source: 'rubric',
          description: `LM rubric evaluation: ${JSON.stringify(rubricResult)}`,
          strength: candidate.rubricOverall,
          producer: 'lm-rubric',
          oracleCallId: result.meta.callId,
        });

        // Record distillation label if dataset available
        if (distillationDataset) {
          distillationDataset.record({
            evidenceId: `rubric::${candidate.id}`,
            rubric: 'judge_rubric',
            axis: 'teleological',
            label: candidate.rubricOverall.toFixed(2),
            score: candidate.rubricOverall,
            source: 'LM_Rubric_Judge',
          });
        }
      }
    } catch (error) {
      logger.warn(`LM rubric judge failed for candidate ${candidate.id}:`, {
        error: errMsg(error),
      });
    }
  }

  return candidates.sort((a, b) => (b.rubricOverall ?? 0) - (a.rubricOverall ?? 0));
}

/** Build prompt for rubric evaluation. */
export function buildRubricPrompt(
  candidate: JudgmentCandidate,
  context: JudgmentContext,
  criteria: Array<{ name: string; description: string; weight: number }>
): string {
  return `
Evaluate the following candidate against the criteria:

Situation: ${context.situation}
Candidate: ${candidate.proposal}
Source: ${candidate.sourceFaculty}
Current confidence: ${candidate.confidence}

Criteria:
${criteria.map((c) => `- ${c.name}: ${c.description} (weight: ${c.weight})`).join('\n')}

Provide scores 0-1 for each criterion.
`.trim();
}

/** Build Zod schema for rubric evaluation. */
export function buildRubricSchema(
  criteria: Array<{ name: string; description: string; weight: number }>
) {
  const shape: Record<string, any> = {};
  for (const c of criteria) {
    shape[c.name] = unitInterval;
  }
  return z.object(shape);
}

/** Stage 5: Learned logistic judge. */
export async function learnedJudgeStage(
  candidates: JudgmentCandidate[],
  context: JudgmentContext,
  learnedJudge: any
): Promise<JudgmentCandidate[]> {
  if (!learnedJudge || candidates.length === 0) return candidates;

  for (const candidate of candidates) {
    candidate.stageReached = 'learned_judge';

    if (candidate.vetoed) continue;

    try {
      const features = learnedJudge.extractFeatures(candidate, context, candidates.length);
      const score = learnedJudge.predict(features);
      candidate.learnedScore = score;
      candidate.confidence = (candidate.confidence + score) / 2;

      candidate.evidence.push({
        source: 'learned',
        description: `Learned judge score: ${score.toFixed(3)}`,
        strength: score,
        producer: 'learned-judge',
      });
    } catch (error) {
      logger.warn(`Learned judge failed for candidate ${candidate.id}:`, {
        error: errMsg(error),
      });
    }
  }

  return candidates.sort((a, b) => (b.learnedScore ?? 0) - (a.learnedScore ?? 0));
}

export { toCandidate };

/** Stage 6: Calibration. */
export async function calibrateStage(
  candidates: JudgmentCandidate[],
  _context: JudgmentContext
): Promise<JudgmentCandidate[]> {
  for (const candidate of candidates) {
    candidate.stageReached = 'calibrate';
  }
  return candidates;
}

/** Term-level relation (TODO16 A10). */
export function termContains(big: any, small: any): boolean {
  if (big === small || big.hash === small.hash) return true;
  if (big.op === 'CONSTANT' || big.op === 'VARIABLE') return false;
  // Would need findSubterms from @senars/terms
  return false;
}

/** Extract proposal term. */
export function proposalTerm(proposal: any): any {
  if (typeof proposal === 'string') return undefined;
  return 'term' in proposal ? proposal.term : proposal;
}
