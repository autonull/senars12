import { getLogger } from './logger.js';
import type { ObserveProgram } from './programs.js';
import type { CheckResult, Finding, Manifest, Verdict } from './schema.js';

export type { Verdict } from './schema.js';

import type { RubricId } from '@senars/decision/types';
import type {
  EmbeddingPointer,
  JudgmentManifold,
  JudgmentQuery,
} from '@senars/lm/system-one/manifold';
import { readBundle, readBundleVerified } from './bundle.js';
import { findingFromCheckFailure } from './checks.js';
import type { CheckContext } from './schema.js';
import { createFindingSignature } from './schema.js';

const logger = getLogger('ObserveReview');

const DEFAULT_REVIEWER_PROMPT = `You are reviewing a SeNARS cognitive run for anomalies. Analyze the provided transcript, event summary, and keyframes.

EVENTS OUTRANK NARRATION. If the event log contradicts the narrative, trust the events.

Report findings with:
- kind: one of [wrong-output, loop, stalled, broken-ui, narration-divergence, unmet-expectation]
- severity: one of [info, warn, fail, uncertain]
- claim: concise description
- evidence: array of {type: "frame"|"cast"|"event"|"mark", id, timestamp, description}
- markId: the mark ID this finding relates to
- expectationId: the success criterion ID (if applicable)
- repairHint: minimal hypothesis for repair (one sentence)

Return JSON array of findings. Empty array if none. Uncertain is allowed.`;

const rubricClaimMap = {
  contradiction_detected_within: (v: number) => `A contradiction is detected within ${v} steps`,
  response_latency_p95: (v: number) => `Response latency p95 is under ${v}ms`,
  min_derivations: (v: number) => `At least ${v} derivations are produced`,
  specific_belief_derived: (v: string) => `The belief "${v}" is derived`,
} as const;

interface ReviewInput {
  narrative: string;
  rubricClaims: string[];
  transcript: string;
  eventSummary: string;
  keyframes: string[];
}

export async function reviewBundle(
  bundleDir: string,
  program: ObserveProgram,
  checks: CheckResult[]
): Promise<Verdict> {
  // During review, verdict.json doesn't exist yet (it's created after review)
  // So skip verdict and checks verification
  const { manifest, events, marks, frames } = await readBundleVerified(bundleDir, {
    verifyChecksums: true,
    verifySequenceGaps: true,
    verifyManifestImmutability: true,
    verifyRepairTask: false,
    verifyGovernanceChain: false,
  });
  const runId = manifest!.runId;

  const input = buildReviewInput(program, events, marks, frames, checks);
  const findings = await callJudgeBatch(
    input,
    program.observe.reviewerPrompt ?? DEFAULT_REVIEWER_PROMPT
  );

  const ctx: CheckContext = {
    bundleDir,
    program,
    events,
    marks,
    frameHashes: frames,
    scenarioResult: {},
  };
  const checkFindings = checks
    .filter((c) => !c.passed)
    .map((c) => findingFromCheckFailure(c, ctx))
    .filter(Boolean) as Finding[];

  const allFindings = [...findings, ...checkFindings];
  const overall = computeOverall(allFindings);

  return { runId, programId: program.name, overall, perception: 'text', findings: allFindings };
}

function buildReviewInput(
  program: ObserveProgram,
  events: any[],
  marks: any[],
  frameHashes: any[],
  _checks: CheckResult[]
): ReviewInput {
  return {
    narrative: buildNarrative(events, marks),
    rubricClaims: buildRubricClaims(program),
    transcript: buildTranscript(events),
    eventSummary: buildEventSummary(events),
    keyframes: frameHashes.slice(0, 12).map((f) => f.hash),
  };
}

function buildNarrative(events: any[], marks: any[]): string {
  const eventTypes = new Map<string, number>();
  for (const entry of events)
    eventTypes.set(
      entry.event?.type ?? 'unknown',
      (eventTypes.get(entry.event?.type ?? 'unknown') ?? 0) + 1
    );
  return [
    'Run narrative:',
    ...marks.map((m) => `  [${m.t}] ${m.label} (${m.id})`),
    '\nEvent counts:',
    ...[...eventTypes.entries()].map(([t, c]) => `  ${t}: ${c}`),
  ].join('\n');
}

function buildRubricClaims(program: ObserveProgram): string[] {
  return [
    'The run completes without crashing',
    ...Object.entries(program.success_criteria)
      .filter(([, v]) => v != null)
      .map(([k, v]) => (rubricClaimMap as any)[k]?.(v) ?? `Unknown criterion: ${k}`),
  ];
}

function buildTranscript(events: any[]): string {
  return events
    .slice(0, 200)
    .map(
      (e) => `[${e.seq}] ${e.event?.type}: ${JSON.stringify(e.event?.payload ?? {}).slice(0, 200)}`
    )
    .join('\n');
}

function buildEventSummary(events: any[]): string {
  const count = (type: string) => events.filter((e) => e.event?.type?.includes(type)).length;
  return `Gate decisions: ${count('Gate')}, Derivations: ${count('DerivationAcceptedEvent')}, Tool executions: ${count('ToolExecutedEvent')}, Budget exhausted: ${count('BudgetExhaustedEvent')}, Contradictions: ${count('ConflictDetectedEvent') + count('BeliefRevisedEvent')}`;
}

async function callJudgeBatch(input: ReviewInput, prompt: string): Promise<Finding[]> {
  try {
    const manifold = await getSystemOneManifold();
    if (!manifold)
      return [
        makeUncertain(
          'reviewer_unavailable',
          'LM reviewer unavailable',
          'SystemOneManifold not initialized'
        ),
      ];

    const query: JudgmentQuery = {
      kind: 'evaluate',
      instruction: `Review this cognitive run:\n\n${prompt}\n\nNARRATIVE:\n${input.narrative}\n\nRUBRIC CLAIMS:\n${input.rubricClaims.join('\n')}\n\nTRANSCRIPT:\n${input.transcript}\n\nEVENT SUMMARY:\n${input.eventSummary}\n\nKEYFRAMES: ${input.keyframes.join(', ')}`,
      rubric: 'groundedness' as RubricId,
      axis: 'epistemic',
    };

    const results = await manifold.judgeBatch(0 as EmbeddingPointer, [query], {
      maxCycles: 1,
      maxDepth: 1,
      maxMemoryOps: 0,
      maxLMCalls: 1,
      consumed: { cycles: 0, depth: 0, memoryOps: 0, llmCalls: 0 },
    });

    const result = results[0];
    if (!result)
      return [
        makeUncertain('reviewer_empty', 'Reviewer returned no result', 'Empty results array'),
      ];
    if (result.abstained)
      return [
        makeUncertain(
          'reviewer_abstained',
          'Reviewer abstained',
          result.abstainReason ?? 'unknown'
        ),
      ];

    return parseFindingsFromResult(result);
  } catch (error) {
    logger.error(
      'judgeBatch call failed',
      error instanceof Error ? error : new Error(String(error))
    );
    return [
      makeUncertain(
        'reviewer_error',
        `Reviewer error: ${error instanceof Error ? error.message : String(error)}`,
        String(error)
      ),
    ];
  }
}

function makeUncertain(sig: string, claim: string, desc: string): Finding {
  return {
    id: `finding_${Date.now()}`,
    signature: `uncertain:${sig}`,
    kind: 'unmet-expectation',
    severity: 'uncertain',
    claim,
    evidence: [{ type: 'event', id: 'reviewer', timestamp: Date.now(), description: desc }],
  };
}

function parseFindingsFromResult(result: any): Finding[] {
  try {
    const parsed = JSON.parse(result.legend ?? result.score?.toString() ?? '{}');
    return Array.isArray(parsed)
      ? parsed.map((f, i) => ({
          id: `finding_${Date.now()}_${i}`,
          signature: createFindingSignature(f.kind, f.expectationId, f.markId),
          kind: f.kind,
          severity: f.severity,
          claim: f.claim,
          evidence: f.evidence ?? [],
          markId: f.markId,
          expectationId: f.expectationId,
          repairHint: f.repairHint,
        }))
      : [];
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
    const { createOpenSystemOneManifold } = await import(
      '@senars/lm/system-one/open-systemone-manifold'
    );
    const { systemOneDefaults } = await import('@senars/config');
    return createOpenSystemOneManifold(systemOneDefaults as any);
  } catch {
    return null;
  }
}
