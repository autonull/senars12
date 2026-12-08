/**
 * Standing fold (TODO15 §1.7/S4.1) — outcome evidence revises artifact
 * standing through `Truth.revision`, mined from the log.
 *
 * An outcome is `{artifactId, episodeId, outcome, weight, evidenceKind,
 * stampIds}` mapping to evidence `(1, w)` / `(0, w)` / no revision for
 * success / failure / neutral. The fold groups by episode (correlated
 * outcomes count once — the strongest), applies in deterministic input
 * order, and scales each revision by `ceiling(kind) · independence` where
 * independence is 0 when the outcome's stamps descend from the artifact's
 * own lineage (self-evidence contributes exactly 0). Decay is query-time
 * only (half-life per policy): the fold itself is pure and replayable.
 */
import { Truth, type TruthValue } from '@senars/kernel/truth';
import type { CognitiveEvent } from '@senars/schemas/cognitive-events';
import { STANDING_POLICIES } from '@senars/generated';

/** Genome standing-policy ids. */
export type StandingPolicyName = keyof typeof STANDING_POLICIES;

/** One mined outcome observation. */
export interface StandingOutcome {
  readonly artifactId: string;
  readonly episodeId: string;
  readonly outcome: 'success' | 'failure' | 'neutral';
  readonly weight: number;
  /** Evidence kind whose ceiling scales the revision. */
  readonly evidenceKind: string;
  /** Supporting stamp ids (independence input). */
  readonly stampIds: readonly string[];
}

/** Standing policy parameters (genome `STANDING_POLICIES`). */
export interface StandingPolicy {
  readonly halfLifeMs: number;
  readonly demoteBelow: number;
  readonly revertBelow: number;
  readonly hysteresis: number;
}

/** The genome standing policy by name (typed refusal on unknown policy). */
export function standingPolicy(name: StandingPolicyName): StandingPolicy {
  return STANDING_POLICIES[name];
}

/** Dependencies the fold cannot invent: kind ceilings and stamp independence. */
export interface StandingDeps {
  /** Trust ceiling for an evidence kind (unknown kinds ⇒ 0, fail-closed). */
  ceilingOf(kind: string): number;
  /** False when the outcome's stamps descend from the artifact's lineage. */
  isIndependent(outcome: StandingOutcome, artifactId: string): boolean;
}

const OUTCOME_RANK: Record<StandingOutcome['outcome'], number> = {
  success: 3,
  failure: 2,
  neutral: 1,
};

/**
 * Group outcomes by episode, keeping the strongest single outcome per
 * episode (success > failure > neutral, then higher weight). Deterministic.
 */
export function strongestPerEpisode(
  outcomes: readonly StandingOutcome[],
  artifactId: string
): StandingOutcome[] {
  const byEpisode = new Map<string, StandingOutcome>();
  for (const outcome of outcomes) {
    if (outcome.artifactId !== artifactId) continue;
    const current = byEpisode.get(outcome.episodeId);
    if (
      !current ||
      OUTCOME_RANK[outcome.outcome] > OUTCOME_RANK[current.outcome] ||
      (OUTCOME_RANK[outcome.outcome] === OUTCOME_RANK[current.outcome] &&
        outcome.weight > current.weight)
    ) {
      byEpisode.set(outcome.episodeId, outcome);
    }
  }
  return [...byEpisode.values()];
}

/**
 * Fold outcomes into a standing value. Pure: same inputs ⇒ same standing,
 * in input order (the log's seq order when mined). Self-evidence and
 * zero-ceiling kinds contribute exactly nothing.
 */
export function foldStanding(
  initial: TruthValue,
  outcomes: readonly StandingOutcome[],
  artifactId: string,
  deps: StandingDeps
): TruthValue {
  let standing = initial;
  for (const outcome of strongestPerEpisode(outcomes, artifactId)) {
    if (outcome.outcome === 'neutral') continue;
    const scale = deps.ceilingOf(outcome.evidenceKind) * (deps.isIndependent(outcome, artifactId) ? 1 : 0);
    const w = outcome.weight * scale;
    if (w <= 0) continue;
    // Kernel confidence caps at 0.999 (createTruth throws above it).
    standing = Truth.revision(
      standing,
      Truth.create(outcome.outcome === 'success' ? 1 : 0, Math.min(w, 0.999))
    );
  }
  return standing;
}

/**
 * Query-time half-life decay (repurposed economy aging parameters): the
 * folded standing is never mutated; confidence decays toward 0 with age.
 */
export function decayStanding(
  standing: TruthValue,
  asOf: number,
  lastOutcomeAt: number,
  policy: StandingPolicy
): TruthValue {
  const ageMs = Math.max(0, asOf - lastOutcomeAt);
  if (ageMs === 0 || policy.halfLifeMs <= 0) return standing;
  const factor = Math.pow(0.5, ageMs / policy.halfLifeMs);
  return Truth.create(standing.f, standing.c * factor);
}

/**
 * Mine outcomes from the cognitive log (C8 repurposed): admission verdicts
 * and accepted derivations are the outcome-bearing families today; effect
 * executor reports join as that surface lands (S4). Deterministic: log order.
 */
export function mineOutcomes(events: readonly CognitiveEvent[]): StandingOutcome[] {
  const outcomes: StandingOutcome[] = [];
  for (const event of events) {
    switch (event.type) {
      case 'proposal.admitted':
        outcomes.push({
          artifactId: event.payload.proposalId,
          episodeId: event.correlationId,
          outcome: 'success',
          weight: 1,
          evidenceKind: 'admission',
          stampIds: [],
        });
        break;
      case 'proposal.rejected':
        outcomes.push({
          artifactId: event.payload.proposalId,
          episodeId: event.correlationId,
          outcome: 'failure',
          weight: 1,
          evidenceKind: 'admission',
          stampIds: [],
        });
        break;
      case 'derivation.accepted':
        outcomes.push({
          artifactId: event.payload.ruleId,
          episodeId: event.payload.derivationId,
          outcome: 'success',
          weight: 1,
          evidenceKind: 'derivation',
          stampIds: [],
        });
        break;
      default:
        break;
    }
  }
  return outcomes;
}
