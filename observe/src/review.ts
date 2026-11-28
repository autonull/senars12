import { getLogger } from './logger.js';
import type { ObserveProgram } from './programs.js';
import type { Manifest, Verdict, Finding, CheckResult } from './schema.js';
export type { Verdict } from './schema.js';
import { createFindingSignature, FindingKind, FindingSeverity } from './schema.js';
import { SystemOneManifold, type JudgmentManifold, type JudgmentQuery, type EmbeddingPointer } from '@senars/lm/system-one/manifold';
import type { RubricId } from '@senars/decision/types';
import { readBundle } from './bundle.js';
import { findingFromCheckFailure, type CheckContext } from './checks.js';
import { buildReviewInput, DEFAULT_REVIEWER_PROMPT, ReviewInput } from './review-input.js';

const logger = getLogger('ObserveReview');

export async function reviewBundle(
  bundleDir: string,
  program: ObserveProgram,
  checks: CheckResult[]
): Promise<Verdict> {
  const data = await readBundle(bundleDir);
  const { manifest, events, marks, frames } = data;
  const runId = manifest!.runId;

  const input = buildReviewInput(program, events, marks, frames, checks);
  const findings = await callJudgeBatch(input, program.observe.reviewerPrompt ?? DEFAULT_REVIEWER_PROMPT);

  const checkFindings = checks
    .filter((c) => !c.passed)
    .map((c) => findingFromCheckFailure(c, { bundleDir, program, events, marks, frameHashes: frames, scenarioResult: {} } as CheckContext));

  const allFindings = [...findings, ...checkFindings.filter(Boolean)] as Finding[];
  const overall = computeOverall(allFindings);

  return { runId, programId: program.name, overall, perception: 'text', findings: allFindings };
}

async function callJudgeBatch(input: ReviewInput, prompt: string): Promise<Finding[]> {
  try {
    const manifold = await getSystemOneManifold();
    if (!manifold) return uncertain('reviewer_unavailable', 'LM reviewer unavailable', 'SystemOneManifold not initialized');

    const rubric: RubricId = 'groundedness';
    const query: JudgmentQuery = {
      kind: 'evaluate',
      instruction: `Review this cognitive run:\n\n${prompt}\n\nNARRATIVE:\n${input.narrative}\n\nRUBRIC CLAIMS:\n${input.rubricClaims.join('\n')}\n\nTRANSCRIPT:\n${input.transcript}\n\nEVENT SUMMARY:\n${input.eventSummary}\n\nKEYFRAMES: ${input.keyframes.join(', ')}`,
      rubric,
      axis: 'epistemic',
    };

    const results = await manifold.judgeBatch(
      0 as EmbeddingPointer,
      [query],
      { maxCycles: 1, maxDepth: 1, maxMemoryOps: 0, maxLMCalls: 1, consumed: { cycles: 0, depth: 0, memoryOps: 0, llmCalls: 0 } }
    );

    const result = results[0];
    if (!result) return uncertain('reviewer_empty', 'Reviewer returned no result', 'Empty results array');
    if (result.abstained) return uncertain('reviewer_abstained', 'Reviewer abstained', result.abstainReason ?? 'unknown');

    return parseFindingsFromResult(result);
  } catch (error) {
    logger.error('judgeBatch call failed', error instanceof Error ? error : new Error(String(error)));
    return uncertain('reviewer_error', `Reviewer error: ${error instanceof Error ? error.message : String(error)}`, String(error));
  }
}

function uncertain(sig: string, claim: string, desc: string): Finding[] {
  return [{ id: `finding_${Date.now()}`, signature: `uncertain:${sig}`, kind: 'unmet-expectation', severity: 'uncertain', claim, evidence: [{ type: 'event', id: 'reviewer', timestamp: Date.now(), description: desc }] }];
}

function parseFindingsFromResult(result: any): Finding[] {
  try {
    const parsed = JSON.parse(result.legend ?? result.score?.toString() ?? '{}');
    return Array.isArray(parsed) ? parsed.map((f, i) => ({
      id: `finding_${Date.now()}_${i}`,
      signature: createFindingSignature(f.kind, f.expectationId, f.markId),
      kind: f.kind,
      severity: f.severity,
      claim: f.claim,
      evidence: f.evidence ?? [],
      markId: f.markId,
      expectationId: f.expectationId,
      repairHint: f.repairHint,
    })) : [];
  } catch {
    return [];
  }
}

function computeOverall(findings: Finding[]): Verdict['overall'] {
  if (findings.some((f) => f.severity === 'fail')) return 'fail';
  if (findings.some((f) => f.severity === 'warn')) return 'warn';
  if (findings.some((f) => f.severity === 'uncertain')) return 'uncertain';
  return 'pass';
}

async function getSystemOneManifold(): Promise<JudgmentManifold | null> {
  try {
    const { createOpenSystemOneManifold } = await import('@senars/lm/system-one/open-systemone-manifold');
    const { systemOneDefaults } = await import('@senars/config');
    return createOpenSystemOneManifold(systemOneDefaults as any);
  } catch {
    return null;
  }
}