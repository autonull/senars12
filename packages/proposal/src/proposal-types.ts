/** Proposal lifecycle contracts — queue limits, boundaries, verdicts, and row tables. */

import type { BudgetOperation } from '@senars/schemas/gate-io';
import type { CognitiveEvent } from '@senars/schemas/cognitive-events';
import type { Proposal, ProposalRejection } from '@senars/schemas/proposal';
import type { BudgetResource } from '@senars/budget/budget-resources';
import type { DSLProgram } from '@senars/admit/dsl';
import type { MutationClassDescriptor } from '@senars/kernel/admission';
import type { BudgetGatePort } from '@senars/kernel/control-budgets';
import type { Stamp } from '@senars/kernel/stamp';
import type { EvidenceVector } from '@senars/kernel/trust';

/** Bounded depth of a seam's own log, matching the kernel gates' rings. */
export const PROPOSAL_LOG_CAPACITY = 1000;

/** How deep each queue may get before its own policy applies. */
export interface ProposalQueueLimits {
  /** Content drops its oldest above this depth; the displaced proposal is recorded. */
  maxPendingContent: number;
  /** A rule proposal is refused above this depth, never displaced. */
  maxPendingRules: number;
}

export const DEFAULT_QUEUE_LIMITS: ProposalQueueLimits = {
  maxPendingContent: 64,
  maxPendingRules: 16,
};

/** What the lifecycle needs to know about the world to judge a proposal. */
export interface ProposalBoundary {
  /** Whether a referenced term still resolves. A reference that does not is a rejection, not a salvage. */
  resolves(reference: string): boolean;
  /**
   * StampStore port for the stage-3 trust floor (TODO15 §1.2/S2c): resolves a
   * proposal's `stampRefs` to stamps. Boundaries that supply no resolver keep
   * the pre-S2c path (stage 1 only); a bound resolver is fail-closed.
   */
  resolveStamp?(stampId: string): Stamp | undefined;
  /** Evidence-kind trust table for the floor (unknown kinds ceiling at 0). */
  trustTable?: Readonly<Record<string, number>>;
  /** Instance clock for the cosign TTL (default `Date.now`); injected by tests/boundaries. */
  now?: () => number;
  /**
   * Resolve a row's `policyDsl` artifact reference to its program (stage 5).
   * A declared policy with no resolver — or an unresolvable reference —
   * refuses `policy`: declared policy never silently passes.
   */
  resolvePolicy?(ref: string): DSLProgram | undefined;
  /** Source-faculty standing for the stage-5 context (absent ⇒ unset variable). */
  standingOf?(source: string): number | undefined;
  /**
   * Instance AutonomyMode ceiling tier (C18): effective tier is the minimum
   * (most restrictive) of the row tier and this ceiling.
   */
  autonomyCeiling?: string;
  /**
   * Autonomy-dial adjustment (C18): may move the effective tier, but the
   * judge clamps it to never exceed the descriptor row's tier.
   */
  adjustTier?(info: {
    readonly tier: string;
    readonly sourceTier?: string;
    readonly standing?: number;
  }): string | undefined;
  /**
   * VOI score for queue ordering (§1.2 queue discipline, S4.4): when bound,
   * `admit()` drains each queue highest-VOI first (id tie-break).
   */
  voiOf?(proposal: Proposal): number;
}

/** Tier restrictiveness ranks: REJECT < review < PR < auto-merge. */
export const TIER_RANK: Readonly<Record<string, number>> = {
  REJECT: 0,
  REQUIRE_HUMAN_REVIEW: 1,
  CREATE_PR: 2,
  AUTO_MERGE: 3,
};

/**
 * Instance infrastructure ports (TODO15 §1.2/S2c): the budget gate the
 * lifecycle quotes against at judge time (stage 2, advisory) and reserves
 * through at commit. Unbound = pre-S2c path; bound = fail-closed.
 */
export interface ProposalPorts {
  budget?: BudgetGatePort;
  /** Class table override (default the loaded genome table); per-instance tables land with profiles. */
  classTable?: readonly MutationClassDescriptor[];
}

/** Mutation-row budget dimension → the budget resource it spends (loaded vocab → leaf table). */
export const DIM_RESOURCE: Readonly<Record<string, BudgetResource>> = {
  cycles: 'cycles',
  derivation: 'cycles',
  llmCalls: 'llmCalls',
};

/**
 * Validation-latency windows per row clock (§1.2 stage 4): evidence stamps
 * older than their class window are stale and refuse at the trust floor.
 */
export const CLOCK_WINDOW_MS: Readonly<Record<string, number>> = {
  ms: 1_000,
  sec: 60_000,
  hours: 3_600_000,
  days: 86_400_000,
  weeks: 604_800_000,
};

/** Mutation-row budget dimension → the gate operation that reserves it. */
export const DIM_OPERATION: Readonly<Record<string, BudgetOperation>> = {
  cycles: 'derivation',
  derivation: 'derivation',
  llmCalls: 'lm-call',
};

/** Where committed events go. The event log is the source of truth for the revision. */
export type ProposalEventSink = (event: CognitiveEvent) => void;

export type AdmissionVerdict =
  | {
      readonly admitted: true;
      readonly proposal: Proposal;
      /** Per-claim evidence adopted at judging (S2b): kinds from the trust profile. */
      readonly evidenceVector?: EvidenceVector;
    }
  | {
      /** Stage 6 (§1.2): held for cosignature — not refused, not committed. */
      readonly admitted: true;
      readonly pendingCosign: { readonly requestedFrom: string; readonly expiresAt: number };
      readonly proposal: Proposal;
      readonly evidenceVector?: EvidenceVector;
    }
  | {
      readonly admitted: false;
      readonly proposal: Proposal;
      readonly reason: ProposalRejection;
      readonly detail: string;
    };

export interface ProposalLifecycleStats {
  /** The committed revision proposals are judged against. Derived from the log. */
  revision: number;
  contentPending: number;
  rulePending: number;
  /** Content proposals the drop-oldest policy displaced. Regenerable, so cheap. */
  contentDropped: number;
  /** Rule proposals the bounded queue refused. Never silent: each is recorded. */
  rulesRefused: number;
  /** Rejections recorded, by reason. The seam's whole audit surface. */
  rejected: number;
  /** Admissions committed. Equal to the `proposal.admitted` events in the log. */
  admitted: number;
  /** Proposals held awaiting cosignature (live only; expiry is lazy at `admit`). */
  cosignPending: number;
}

