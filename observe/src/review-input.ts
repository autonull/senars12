import type { ObserveProgram } from './programs.js';
import type { CheckResult } from './schema.js';

export interface ReviewInput {
  narrative: string;
  rubricClaims: string[];
  transcript: string;
  eventSummary: string;
  keyframes: string[];
}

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

const rubricClaimMap: Record<string, (value: any) => string> = {
  contradiction_detected_within: (v) => `A contradiction is detected within ${v} steps`,
  response_latency_p95: (v) => `Response latency p95 is under ${v}ms`,
  min_derivations: (v) => `At least ${v} derivations are produced`,
  specific_belief_derived: (v) => `The belief "${v}" is derived`,
};

export function buildReviewInput(
  program: ObserveProgram,
  events: any[],
  marks: any[],
  frameHashes: any[],
  checks: CheckResult[]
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
  for (const entry of events) {
    const type = entry.event?.type ?? 'unknown';
    eventTypes.set(type, (eventTypes.get(type) ?? 0) + 1);
  }
  return ['Run narrative:', ...marks.map((m) => `  [${m.t}] ${m.label} (${m.id})`), '\nEvent counts:', ...[...eventTypes.entries()].map(([type, count]) => `  ${type}: ${count}`)].join('\n');
}

function buildRubricClaims(program: ObserveProgram): string[] {
  return ['The run completes without crashing', ...Object.entries(program.success_criteria)
    .filter(([, value]) => value != null)
    .map(([key, value]) => rubricClaimMap[key]?.(value) ?? `Unknown criterion: ${key}`)];
}

function buildTranscript(events: any[]): string {
  return events.slice(0, 200).map((e) => `[${e.seq}] ${e.event?.type}: ${JSON.stringify(e.event?.payload ?? {}).slice(0, 200)}`).join('\n');
}

function buildEventSummary(events: any[]): string {
  const count = (type: string) => events.filter((e) => e.event?.type?.includes(type) ?? e.event?.type === type).length;
  return `Gate decisions: ${count('Gate')}, Derivations: ${count('DerivationAcceptedEvent')}, Tool executions: ${count('ToolExecutedEvent')}, Budget exhausted: ${count('BudgetExhaustedEvent')}, Contradictions: ${count('ConflictDetectedEvent') + count('BeliefRevisedEvent')}`;
}

export { DEFAULT_REVIEWER_PROMPT };