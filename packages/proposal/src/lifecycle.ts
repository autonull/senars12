/**
 * The proposal lifecycle (TODO29.a §3.3, §5.3).
 *
 * `docs/proposal-protocol.md` is where each of the eight decisions is written
 * down; this module is where they are **enforced**, and it is deliberately a pure
 * state machine over a sink of events — no gates, no memory, no NAR internals.
 * Everything the seam needs to be correct is a function of `(queued proposals,
 * committed revision, resolvable references)`, which is what makes it replayable
 * (A9) and testable without a cycle.
 *
 * The load-bearing properties, in the order §3.3 states them:
 *
 * 1. **Two queues, two overflow policies.** Content is regenerable, so it drops
 *    oldest and says so in a counter. A rule *is* the learned capability, so its
 *    queue refuses the newest with a recorded rejection the operator can see.
 *    One policy for both is the mistake a single `Proposal` interface invites.
 * 2. **A proposal is a request to a gate.** {@link ProposalLifecycle.judge} is a
 *    pure function returning a verdict; it mutates nothing. The caller routes
 *    the verdict through the gates.
 * 3. **Admission is one committed transition.** {@link ProposalLifecycle.commit}
 *    appends exactly one `proposal.admitted` event and advances the revision the
 *    next boundary judges against, so the log and the caller cannot disagree.
 * 4. **Application happens at a declared boundary.** `admit` is called from the
 *    `authorize` stage and nowhere else; "apply whenever it arrives" is not
 *    reachable from here.
 */

import type { CognitiveEvent } from '@senars/schemas/cognitive-events';
import type { BudgetOperation } from '@senars/schemas/gate-io';
import type { Proposal, ProposalRejectedEvent, ProposalRejection } from '@senars/schemas/proposal';
import { PROPOSAL_SCHEMA_VERSION, validateProposal } from '@senars/schemas/proposal';
import { BoundedRing, incrementCount, pushCapped, removeBy } from '@senars/util/collections';
import { makeId } from '@senars/util/id';
import { BUDGET_RESOURCES, type BudgetResource } from '@senars/budget/budget-resources';
import type { DSLProgram } from '@senars/admit/dsl';
import { MUTATION_CLASS_TABLE } from '@senars/governance/mutation-classes';
import { checkEffects, findClass, type MutationClassDescriptor } from '@senars/kernel/admission';
import type { BudgetGatePort } from '@senars/kernel/control-budgets';
import type { Stamp } from '@senars/kernel/stamp';
import { computeTrustProfile, reviseEvidenceVector, type EvidenceVector } from '@senars/kernel/trust';
import { evaluatePolicy } from './policy-dsl';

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
const TIER_RANK: Readonly<Record<string, number>> = {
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
const DIM_RESOURCE: Readonly<Record<string, BudgetResource>> = {
  cycles: 'cycles',
  derivation: 'cycles',
  llmCalls: 'llmCalls',
};

/**
 * Validation-latency windows per row clock (§1.2 stage 4): evidence stamps
 * older than their class window are stale and refuse at the trust floor.
 */
const CLOCK_WINDOW_MS: Readonly<Record<string, number>> = {
  ms: 1_000,
  sec: 60_000,
  hours: 3_600_000,
  days: 86_400_000,
  weeks: 604_800_000,
};

/** Mutation-row budget dimension → the gate operation that reserves it. */
const DIM_OPERATION: Readonly<Record<string, BudgetOperation>> = {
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

export class ProposalLifecycle {
  private content: Proposal[] = [];
  private rules: Proposal[] = [];
  private revision = 0;
  private contentDropped = 0;
  private rulesRefused = 0;
  private rejected = 0;
  private admitted = 0;
  private readonly rejections = new Map<ProposalRejection, number>();
  /** Adopted per-claim evidence vectors, keyed by content term (S2b). */
  private readonly claimVectors = new Map<string, EvidenceVector>();
  private readonly cosignHolds = new Map<string, { proposal: Proposal; expiresAt: number; evidenceVector?: EvidenceVector }>();
  private nowFn: () => number = Date.now;

  private readonly classTable: readonly MutationClassDescriptor[];

  constructor(
    private readonly limits: ProposalQueueLimits = DEFAULT_QUEUE_LIMITS,
    private readonly record: ProposalEventSink = () => {},
    private readonly ports: ProposalPorts = {}
  ) {
    this.classTable = ports.classTable ?? MUTATION_CLASS_TABLE;
  }

  /**
   * Rebuild a ledger from a recorded event stream. The revision comes from the
   * log rather than from a counter, which is what "the event that records
   * admission is the source of truth for the resulting table revision" means
   * operationally — an interruption between admission and index update loses
   * nothing, because the index is a projection of these events.
   */
  static fromEvents(
    events: readonly CognitiveEvent[],
    limits: ProposalQueueLimits = DEFAULT_QUEUE_LIMITS,
    record: ProposalEventSink = () => {}
  ): ProposalLifecycle {
    const lifecycle = new ProposalLifecycle(limits, record);
    for (const event of events) {
      if (event.type === 'proposal.admitted') {
        lifecycle.revision = event.payload.resultingRevision;
        lifecycle.admitted++;
      } else if (event.type === 'proposal.rejected') {
        lifecycle.countRejection(event.payload.reason);
      }
    }
    return lifecycle;
  }

  /**
   * The trigger is a **budget of cycles**, never a wall clock: a caller reaches
   * here because enough un-committed work accumulated, and `cyclesPerProposal`
   * on the envelope is the contract that says how much.
   *
   * Returns `true` when the proposal is queued. A content proposal above capacity
   * displaces the oldest and still returns `true` — the caller did nothing wrong.
   * A rule proposal above capacity is refused, and the refusal is recorded.
   */
  submit(proposal: Proposal): boolean {
    const parsed = validateProposal(proposal);
    if (parsed.kind === 'rule') {
      if (this.rules.length >= this.limits.maxPendingRules) {
        this.rulesRefused++;
        this.refuse(parsed, 'queue-overflow', `rule queue full at ${this.limits.maxPendingRules}`);
        return false;
      }
      this.rules.push(parsed);
      return true;
    }
    // Drop-oldest, not refuse: the queue is already at or below capacity on entry
    // (each submit leaves it so), so at most one entry is ever displaced.
    const displaced = pushCapped(this.content, parsed, this.limits.maxPendingContent);
    if (displaced) {
      this.contentDropped++;
      this.refuse(displaced, 'queue-overflow', 'content drop-oldest');
    }
    return true;
  }

  /** The unit of work: one proposal per admission pass. */
  pending(): number {
    return this.content.length + this.rules.length;
  }

  /**
   * The applicability rule (§3.3), as a pure function of the boundary. A
   * proposal is checked against the committed revision, its schema version, and
   * whether everything it reads still resolves — in that order, because a stale
   * base is a different failure from an evicted reference and an operator needs
   * to tell them apart.
   */
  judge(
    proposal: Proposal,
    boundary: ProposalBoundary = { resolves: () => true }
  ): AdmissionVerdict {
    const refused = (reason: ProposalRejection, detail: string): AdmissionVerdict => ({
      admitted: false,
      proposal,
      reason,
      detail,
    });
    if (proposal.schemaVersion !== PROPOSAL_SCHEMA_VERSION) {
      return refused(
        'schema-version',
        `schema v${proposal.schemaVersion} against a core at v${PROPOSAL_SCHEMA_VERSION}`
      );
    }
    let cosignHeld: { requestedFrom: string; expiresAt: number } | undefined;
    let trustCeiling: number | undefined;
    let evidenceVector: EvidenceVector | undefined;
    if (proposal.mutationClass !== undefined) {
      const row = findClass(this.classTable, proposal.mutationClass);
      if (!row) {
        return refused(
          'unknown-mutation-class',
          `unknown mutation class '${proposal.mutationClass}'`
        );
      }
      const effectCheck = checkEffects(row, proposal.effects ?? { writes: [], egress: [] });
      if (!effectCheck.ok) {
        return refused('effect-barred', effectCheck.detail);
      }
      // Stage 2 (§1.2): budget quote — advisory arithmetic on the gate's
      // remaining budget (no charge; the reserve is at commit). Price is the
      // proposal's declared cycle budget against every dimension the row
      // declares; an unpriceable dimension refuses fail-closed.
      if (this.ports.budget) {
        const budget = this.ports.budget.getBudget();
        for (const dim of row.budgetDims) {
          const resource = DIM_RESOURCE[dim];
          if (!resource) {
            return refused('budget', `unpriceable budget dimension '${dim}' for class '${row.id}'`);
          }
          const remaining = budget[BUDGET_RESOURCES[resource].total] - budget.consumed[resource];
          if (proposal.cyclesPerProposal > remaining) {
            return refused(
              'budget',
              `quote ${proposal.cyclesPerProposal} exceeds remaining ${remaining} on '${dim}'`
            );
          }
        }
      }
      // Stage 3 (§1.2): the computed trust profile of the proposal's evidence
      // stamps must clear the class row's floor and carry every required kind.
      // Active only at boundaries that bind the StampStore port — unbound
      // boundaries are the pre-S2c path, a bound resolver never salvages.
      if (boundary.resolveStamp) {
        const refs: Stamp['evidenceRefs'][number][] = [];
        const stamps: Stamp[] = [];
        for (const stampId of proposal.stampRefs ?? []) {
          const stamp = boundary.resolveStamp(stampId);
          if (!stamp) return refused('trust-floor', `unresolvable stamp '${stampId}'`);
          stamps.push(stamp);
          refs.push(...stamp.evidenceRefs);
        }
        const profile = computeTrustProfile(refs, boundary.trustTable ?? {}, {
          collapse: row.collapseRule,
        });
        trustCeiling = profile.ceiling;
        if (proposal.kind === 'content' && proposal.payload.truth) {
          const observation = {
            f: proposal.payload.truth.frequency,
            c: proposal.payload.truth.confidence,
          };
          const prior = this.claimVectors.get(proposal.payload.term) ?? {};
          evidenceVector = Object.keys(profile.perKind).reduce(
            (acc, kind) => reviseEvidenceVector(acc, kind, observation),
            prior
          );
        }
        const missingKinds = row.requiredEvidenceKinds.filter((kind) => !(kind in profile.perKind));
        if (missingKinds.length > 0) {
          return refused(
            'trust-floor',
            `missing required evidence kinds: ${missingKinds.join(', ')}`
          );
        }
        if (profile.ceiling < row.minTrust) {
          return refused(
            'trust-floor',
            `trust ceiling ${profile.ceiling} below class floor ${row.minTrust}`
          );
        }
        // Stage 4 (§1.2): validation evidence freshness per the row clock.
        // Active only at clock-bound boundaries: stamp timestamps live in the
        // instance-clock domain, so an unbound (wall-clock) comparison would
        // refuse everything minted by a deterministic clock.
        if (boundary.now) {
          const windowMs = CLOCK_WINDOW_MS[row.clock];
          if (windowMs === undefined) {
            return refused('validation', `unknown validation clock '${row.clock}' for class '${row.id}'`);
          }
          const now = boundary.now();
          const stale = stamps.find((s) => now - s.ts > windowMs);
          if (stale) {
            return refused(
              'validation',
              `evidence stamp '${stale.id}' older than ${row.clock} window (${windowMs}ms)`
            );
          }
        }
      }
      const sourceTier = proposal.source?.split(':')[0];
      // Stage 5 (§1.2): the row's declared DSL policy over the pure context.
      // Comparison-only, fuel-metered; unresolvable or failing policy refuses.
      if (row.policyDsl !== undefined) {
        const program = boundary.resolvePolicy?.(row.policyDsl);
        if (!program) {
          return refused('policy', `unresolvable policyDsl '${row.policyDsl}'`);
        }
        const outcome = evaluatePolicy(program, {
          trustCeiling,
          sourceTier,
          standing: proposal.source ? boundary.standingOf?.(proposal.source) : undefined,
        });
        if (!outcome.ok) return refused('policy', outcome.detail);
      }
      // Stages 5–6 (§1.2): source-tier policy. Effective tier = min(row tier,
      // instance ceiling), then dial adjustment clamped to the row bound.
      // REJECT refuses outright; review tiers hold pending cosignature.
      let tier = sourceTier ? row.tierBySource[sourceTier] : undefined;
      if (tier !== undefined && sourceTier !== undefined) {
        const rowTier = tier;
        const rowRank = TIER_RANK[rowTier];
        const ceiling = boundary.autonomyCeiling;
        const ceilingRank = ceiling !== undefined ? TIER_RANK[ceiling] : undefined;
        if (
          ceiling !== undefined &&
          ceilingRank !== undefined &&
          rowRank !== undefined &&
          ceilingRank < rowRank
        ) {
          tier = ceiling;
        }
        const adjusted = boundary.adjustTier?.({
          tier,
          sourceTier,
          standing: proposal.source ? boundary.standingOf?.(proposal.source) : undefined,
        });
        if (
          adjusted !== undefined &&
          TIER_RANK[adjusted] !== undefined &&
          rowRank !== undefined &&
          TIER_RANK[adjusted] <= rowRank
        ) {
          tier = adjusted;
        }
      }
      if (tier === 'REJECT') {
        return refused(
          'policy',
          `source tier '${sourceTier}' is barred from class '${row.id}' by table row`
        );
      }
      if (tier === 'CREATE_PR' || tier === 'REQUIRE_HUMAN_REVIEW') {
        cosignHeld = {
          requestedFrom: 'human',
          expiresAt: (boundary.now?.() ?? Date.now()) + row.pendingTtlMs,
        };
      }
    }
    if (proposal.baseRevision !== this.revision) {
      return refused(
        'stale-revision',
        `base r${proposal.baseRevision} against committed r${this.revision}`
      );
    }
    const missing = proposal.references.filter((reference) => !boundary.resolves(reference));
    if (missing.length > 0) {
      return refused('evicted-reference', `unresolved: ${missing.join(', ')}`);
    }
    if (proposal.kind === 'rule' && !proposal.payload.body) {
      return refused('failed-schema', 'a rule proposal requires a body');
    }
    if (cosignHeld)
      return {
        admitted: true,
        pendingCosign: cosignHeld,
        proposal,
        ...(evidenceVector ? { evidenceVector } : {}),
      };
    return { admitted: true, proposal, ...(evidenceVector ? { evidenceVector } : {}) };
  }

  /**
   * Drain and judge everything queued at this boundary, then record a rejection
   * for each that did not clear. Both queues drain and each proposal takes its
   * own verdict, so one stale content proposal cannot take a fresh rule proposal
   * down with it.
   *
   * Judging is not committing: a verdict is a request the caller routes through
   * the gates, and only {@link commit} advances the revision.
   */
  admit(boundary: ProposalBoundary = { resolves: () => true }): AdmissionVerdict[] {
    this.nowFn = boundary.now ?? Date.now;
    this.sweepCosignExpires();
    if (boundary.voiOf) {
      const voiOf = boundary.voiOf;
      const byVoi = (a: Proposal, b: Proposal): number =>
        voiOf(b) - voiOf(a) ||
        (a.proposalId < b.proposalId ? -1 : a.proposalId > b.proposalId ? 1 : 0);
      this.content.sort(byVoi);
      this.rules.sort(byVoi);
    }
    const batch = [
      ...this.content.splice(0, this.content.length),
      ...this.rules.splice(0, this.rules.length),
    ];
    return batch.map((proposal) => {
      const verdict = this.judge(proposal, boundary);
      if (verdict.admitted && 'pendingCosign' in verdict) this.holdCosign(verdict);
      else if (!verdict.admitted) this.refuse(proposal, verdict.reason, verdict.detail);
      return verdict;
    });
  }

  /**
   * Record a cosignature on a held proposal (stage 6 → 7): the held verdict
   * was judged admissible when held, so approval returns it for `commit`
   * without re-judging. An expired hold takes the refusal path, never a salvage.
   */
  cosign(proposalId: string): AdmissionVerdict | undefined {
    const held = this.cosignHolds.get(proposalId);
    if (!held) return undefined;
    this.cosignHolds.delete(proposalId);
    if (this.nowFn() >= held.expiresAt) {
      this.refuse(held.proposal, 'cosign-expired', `cosign window expired at ${held.expiresAt}`);
      return undefined;
    }
    return { admitted: true, proposal: held.proposal, ...(held.evidenceVector ? { evidenceVector: held.evidenceVector } : {}) };
  }

  /** Hold a pending-cosign proposal and record the request (§1.2 stage 6). Reserves nothing. */
  private holdCosign(
    verdict: Extract<AdmissionVerdict, { pendingCosign: { requestedFrom: string; expiresAt: number } }>
  ): void {
    this.cosignHolds.set(verdict.proposal.proposalId, {
      proposal: verdict.proposal,
      expiresAt: verdict.pendingCosign.expiresAt,
      evidenceVector: verdict.evidenceVector,
    });
    this.record({
      type: 'proposal.cosign-requested',
      engine: 'proposer',
      timestamp: Date.now(),
      correlationId: makeId(),
      payload: {
        proposalId: verdict.proposal.proposalId,
        kind: verdict.proposal.kind,
        requestedFrom: verdict.pendingCosign.requestedFrom,
        expiresAt: verdict.pendingCosign.expiresAt,
        observedRevision: this.revision,
      },
    });
  }

  /** Lazy TTL expiry (§1.8): folds never read a clock, so holds expire only when touched at a boundary. */
  private sweepCosignExpires(): void {
    const now = this.nowFn();
    for (const [proposalId, held] of this.cosignHolds) {
      if (now >= held.expiresAt) {
        this.cosignHolds.delete(proposalId);
        this.refuse(held.proposal, 'cosign-expired', `cosign window expired at ${held.expiresAt}`);
      }
    }
  }

  /**
   * The single committed state transition: one admitted proposal, one event, one
   * revision. The revision is assigned **here** rather than in `judge`, because a
   * boundary admits a batch and every admission in it advances the table — a
   * verdict that carried a revision would have been computed against a revision
   * its own predecessor had not reached yet.
   *
   * The returned revision is the one the event states, so the log and the caller
   * cannot disagree about what happened.
   */
  commit(verdict: AdmissionVerdict, correlationId: string = makeId()): number {
    if (!verdict.admitted || 'pendingCosign' in verdict) return -1;
    // Reserve (§1.2 stage 7): charge each quoted dimension through the gate
    // before the transition is counted — a refusal is recorded, never silent.
    // (Rows today declare a single dimension; a multi-dimension refusal after
    // an earlier charge stands as a committed partial charge, per §1.10.)
    if (this.ports.budget && verdict.proposal.mutationClass !== undefined) {
      const row = findClass(this.classTable, verdict.proposal.mutationClass);
      if (!row) {
        this.refuse(
          verdict.proposal,
          'unknown-mutation-class',
          `unknown mutation class '${verdict.proposal.mutationClass}'`
        );
        return -1;
      }
      for (const dim of row.budgetDims) {
        const operation = DIM_OPERATION[dim];
        if (!operation) {
          this.refuse(verdict.proposal, 'budget', `unpriceable budget dimension '${dim}'`);
          return -1;
        }
        const out = this.ports.budget.check({
          operation,
          estimatedCost: verdict.proposal.cyclesPerProposal,
          correlationId,
        });
        if (!out.granted) {
          this.refuse(verdict.proposal, 'budget', `reserve refused on '${dim}'`);
          return -1;
        }
      }
    }
    this.admitted++;
    this.revision++;
    if (verdict.evidenceVector && verdict.proposal.kind === 'content') {
      this.claimVectors.set(verdict.proposal.payload.term, verdict.evidenceVector);
    }
    this.record({
      type: 'proposal.admitted',
      engine: 'proposer',
      timestamp: Date.now(),
      correlationId,
      causationId: verdict.proposal.proposalId,
      payload: {
        proposalId: verdict.proposal.proposalId,
        kind: verdict.proposal.kind,
        schemaVersion: verdict.proposal.schemaVersion,
        baseRevision: verdict.proposal.baseRevision,
        resultingRevision: this.revision,
        // Intent/effect separation (§1.2): declared egress becomes pending
        // effects for post-commit executors — admission itself does no IO.
        ...(verdict.proposal.effects?.egress.length
          ? {
              pendingEffects: verdict.proposal.effects.egress.map((kind, i) => ({
                id: `${correlationId}:${i}`,
                kind,
              })),
            }
          : {}),
        ...(verdict.evidenceVector ? { evidenceVector: verdict.evidenceVector } : {}),
      },
    });
    return this.revision;
  }

  /** Withdraw a queued proposal before the boundary. Recorded, so a cancellation is not a silence. */
  cancel(proposalId: string): boolean {
    return this.withdraw(this.content, proposalId) || this.withdraw(this.rules, proposalId);
  }

  private withdraw(queue: Proposal[], proposalId: string): boolean {
    const proposal = removeBy(queue, ({ proposalId: id }) => id === proposalId);
    if (!proposal) return false;
    this.refuse(proposal, 'cancelled', 'cancelled before the boundary');
    return true;
  }

  stats(): ProposalLifecycleStats {
    return {
      revision: this.revision,
      contentPending: this.content.length,
      rulePending: this.rules.length,
      contentDropped: this.contentDropped,
      rulesRefused: this.rulesRefused,
      rejected: this.rejected,
      admitted: this.admitted,
      cosignPending: this.cosignHolds.size,
    };
  }

  rejectionCounts(): ReadonlyMap<ProposalRejection, number> {
    return new Map(this.rejections);
  }

  /** The one place a rejection is counted and appended, so no rejection can be silent. */
  private refuse(proposal: Proposal, reason: ProposalRejection, detail: string): void {
    this.countRejection(reason);
    const event: ProposalRejectedEvent = {
      type: 'proposal.rejected',
      engine: 'proposer',
      timestamp: Date.now(),
      correlationId: makeId(),
      payload: {
        proposalId: proposal.proposalId,
        kind: proposal.kind,
        reason,
        detail,
        observedRevision: this.revision,
      },
    };
    this.record(event);
  }

  private countRejection(reason: ProposalRejection): void {
    this.rejected++;
    incrementCount(this.rejections, reason, 1);
  }
}
