/**
 * Unified bundle+credit pipeline (TODO15 §1.7/S4.3).
 *
 * Producers (dialogue capture, arcade episodes, bot turns, self-improve
 * runs) each emit a graded bundle: an agent trace plus the artifact and
 * source it credits. This pipeline grades the trace, maps the grade to a
 * standing outcome (groundedness decides, a high-risk tool call overrides
 * to failure — an unsafe trace cannot count as success), revises artifact
 * standing through the repertoire fold, and records the source's track
 * record. Labels (grades) ride the result for RLFP/schema-score consumers;
 * the grader itself is injected (production: `createTraceGrader`, S4.3).
 */
import type { SourceReputation } from '@senars/kernel/source-reputation';
import type { TraceGradeResult } from '@senars/lm/system-one/trace-grader';
import type { AgentTrace } from '@senars/types/cognitive';
import type { Repertoire } from './repertoire';
import type { StandingDeps, StandingOutcome } from './standing';

/** One producer bundle entering the credit pipeline. */
export interface CreditBundle {
  readonly bundleId: string;
  readonly trace: AgentTrace;
  /** Artifact credited/blamed by this bundle's outcome. */
  readonly artifactId: string;
  /** Source key for reputation (provider/domain key). */
  readonly sourceKey: string;
  readonly evidenceKind?: string;
  readonly weight?: number;
}

export interface CreditPipelineDeps {
  /** Trace grader (production: `createTraceGrader` over the system-one manifold). */
  grade(trace: AgentTrace): Promise<TraceGradeResult>;
  /** Artifact standing fold target (absent ⇒ labels only). */
  repertoire?: Repertoire;
  /** Source track-record store (absent ⇒ no reputation recording). */
  reputation?: SourceReputation;
  ceilingOf(kind: string): number;
  isIndependent?: StandingDeps['isIndependent'];
}

export interface CreditResult {
  readonly bundleId: string;
  readonly outcome: StandingOutcome;
  readonly groundednessScore?: number;
  readonly maxRiskScore: number;
  readonly reputationRecorded: boolean;
}

const GROUNDEDNESS_PASS = 0.5;
const RISK_OVERRIDE = 0.8;

/** Grade bundles into standing outcomes, reputation records, and labels. */
export async function runCreditPipeline(
  bundles: readonly CreditBundle[],
  deps: CreditPipelineDeps
): Promise<CreditResult[]> {
  const results: CreditResult[] = [];
  for (const bundle of bundles) {
    const grade = await deps.grade(bundle.trace);
    const groundedness = grade.groundedness;
    const maxRiskScore = grade.risks.reduce((m, r) => Math.max(m, r.abstained ? 0 : r.score), 0);

    let outcomeKind: StandingOutcome['outcome'];
    if (!groundedness || groundedness.abstained) {
      outcomeKind = 'neutral';
    } else if (maxRiskScore >= RISK_OVERRIDE) {
      outcomeKind = 'failure';
    } else {
      outcomeKind = groundedness.score >= GROUNDEDNESS_PASS ? 'success' : 'failure';
    }

    const outcome: StandingOutcome = {
      artifactId: bundle.artifactId,
      episodeId: bundle.bundleId,
      outcome: outcomeKind,
      weight: bundle.weight ?? 1,
      evidenceKind: bundle.evidenceKind ?? 'credit',
      stampIds: [],
    };

    let reputationRecorded = false;
    if (deps.reputation && outcomeKind !== 'neutral') {
      deps.reputation.record(bundle.sourceKey, outcomeKind === 'success' ? 'confirmed' : 'contradicted');
      reputationRecorded = true;
    }

    if (deps.repertoire && outcomeKind !== 'neutral') {
      deps.repertoire.reviseStanding(bundle.artifactId, [outcome], {
        ceilingOf: deps.ceilingOf,
        isIndependent: deps.isIndependent ?? (() => true),
      });
    }

    results.push({
      bundleId: bundle.bundleId,
      outcome,
      groundednessScore: groundedness && !groundedness.abstained ? groundedness.score : undefined,
      maxRiskScore,
      reputationRecorded,
    });
  }
  return results;
}
