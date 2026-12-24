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

import {
  type AdmissionVerdict,
  type ProposalBoundary,
  type ProposalEventSink,
  type ProposalLifecycleStats,
  type ProposalPorts,
  type ProposalQueueLimits,
  DEFAULT_QUEUE_LIMITS,
  DIM_OPERATION,
  PROPOSAL_LOG_CAPACITY,
} from './proposal-types';
import { judgeProposal } from './proposal-judge';

export type {
  AdmissionVerdict,
  ProposalBoundary,
  ProposalEventSink,
  ProposalLifecycleStats,
  ProposalPorts,
  ProposalQueueLimits,
} from './proposal-types';
export { DEFAULT_QUEUE_LIMITS, PROPOSAL_LOG_CAPACITY } from './proposal-types';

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

  judge(
    proposal: Proposal,
    boundary: ProposalBoundary = { resolves: () => true }
  ): AdmissionVerdict {
    return judgeProposal(
      {
        revision: this.revision,
        classTable: this.classTable,
        ports: this.ports,
        claimVectors: this.claimVectors,
      },
      proposal,
      boundary
    );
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
