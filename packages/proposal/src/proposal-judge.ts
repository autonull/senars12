/** Proposal applicability judge — pure over lifecycle state and boundary. */

import { PROPOSAL_SCHEMA_VERSION, type Proposal, type ProposalRejection } from '@senars/schemas/proposal';
import { BUDGET_RESOURCES } from '@senars/budget/budget-resources';
import { checkEffects, findClass, type MutationClassDescriptor } from '@senars/kernel/admission';
import { computeTrustProfile, reviseEvidenceVector, type EvidenceVector } from '@senars/kernel/trust';
import type { Stamp } from '@senars/kernel/stamp';
import { evaluatePolicy } from './policy-dsl';
import {
  CLOCK_WINDOW_MS,
  DIM_RESOURCE,
  TIER_RANK,
  type AdmissionVerdict,
  type ProposalBoundary,
  type ProposalPorts,
} from './proposal-types';

export interface ProposalJudgeState {
  revision: number;
  classTable: readonly MutationClassDescriptor[];
  ports: ProposalPorts;
  claimVectors: Map<string, EvidenceVector>;
}

export function judgeProposal(
  deps: ProposalJudgeState,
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
      const row = findClass(deps.classTable, proposal.mutationClass);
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
      if (deps.ports.budget) {
        const budget = deps.ports.budget.getBudget();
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
          const prior = deps.claimVectors.get(proposal.payload.term) ?? {};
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
    if (proposal.baseRevision !== deps.revision) {
      return refused(
        'stale-revision',
        `base r${proposal.baseRevision} against committed r${deps.revision}`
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
