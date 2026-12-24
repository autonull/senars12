/**
 * Repertoire — artifact lifecycle for beliefs, skills, faculties, and rules.
 *
 * The repertoire is a fold over its admission events (TODO15 §1.6/S2d): the
 * event stream is the truth, the in-memory indexes are a cache rebuilt by
 * replaying the events through the same `applyEvent` the live operations use.
 * Kinds, statuses, and standing modes are genome vocabulary (single
 * declaration), not local lists.
 */

import { SenarsError } from '@senars/errors/senars-error';
import type { Term } from '@senars/terms/kernel-terms';
import type { TruthValue } from '@senars/kernel/truth';
import type { EvidenceVector } from '@senars/kernel/trust';
import type { Stamp } from '@senars/kernel/types';
import {
  decayStanding,
  foldStanding,
  standingPolicy,
  type StandingDeps,
  type StandingOutcome,
  type StandingPolicyName,
} from './standing';
import {
  type AdmissionEvent,
  type Artifact,
  type ArtifactKind,
  type GovernanceActor,
  type RepertoireConfig,
} from './repertoire-types';
import { RepertoireStore } from './repertoire-store';

export * from './repertoire-types';

/** Repertoire — the artifact registry. */
export class Repertoire extends RepertoireStore {
  /** Admit a new artifact. */
  admit(
    id: string,
    kind: ArtifactKind,
    term: Term,
    truth: TruthValue,
    stamp: Stamp | undefined,
    tags: string[] = [],
    dependencies: string[] = [],
    actor = 'system',
    /** Domain payload carried on the admit event (e.g. a mission-overlay spec). */
    overlay?: unknown,
    /** Evidence vector adopted at admission (S2b), carried on the admit event. */
    evidence?: EvidenceVector
  ): Artifact {
    this.assertGovernanceAccess(kind, actor);
    // Check capacity
    const kindSet = this.byKind.get(kind)!;
    const maxPerKind = this.config.maxPerKind[kind] ?? 1000;
    if (kindSet.size >= maxPerKind) {
      throw new SenarsError(`Capacity exceeded for kind: ${kind}`, 'VALIDATION_ERROR');
    }

    const now = this.clock.now();
    // The admit event carries the full payload — it is the fold's input, so
    // replay reconstructs the artifact from events alone.
    const event: AdmissionEvent = {
      type: 'admit',
      artifactId: id,
      timestamp: now,
      reason: 'Initial admission',
      actor,
      previousStatus: 'candidate',
      newStatus: 'admitted',
      metadata: {
        kind,
        tags,
        term,
        payloadTruth: truth,
        stamp,
        dependencies,
        ...(overlay !== undefined ? { overlay } : {}),
        ...(evidence !== undefined ? { evidence } : {}),
      },
    };
    this.applyEvent(event);
    return this.artifacts.get(id)!;
  }

  /** Demote an artifact. */
  demote(id: string, reason: string, actor = 'system'): Artifact | null {
    const artifact = this.artifacts.get(id);
    if (!artifact || artifact.status !== 'admitted') {
      return null;
    }
    this.assertGovernanceAccess(artifact.kind, actor);

    const now = this.clock.now();
    const event: AdmissionEvent = {
      type: 'demote',
      artifactId: id,
      timestamp: now,
      reason,
      actor,
      previousStatus: artifact.status,
      newStatus: 'demoted',
      metadata: {},
    };

    this.applyEvent(event);
    return this.artifacts.get(id) ?? null;
  }

  /** Retire an artifact. */
  retire(id: string, reason: string, actor = 'system'): Artifact | null {
    const artifact = this.artifacts.get(id);
    if (!artifact || artifact.status === 'retired') {
      return null;
    }
    this.assertGovernanceAccess(artifact.kind, actor);

    const now = this.clock.now();
    const event: AdmissionEvent = {
      type: 'retire',
      artifactId: id,
      timestamp: now,
      reason,
      actor,
      previousStatus: artifact.status,
      newStatus: 'retired',
      metadata: {},
    };

    this.applyEvent(event);
    return this.artifacts.get(id) ?? null;
  }

  /** Rollback last admission event. */
  rollback(id: string, actor = 'system'): Artifact | null {
    if (!this.config.rollbackEnabled) {
      throw new SenarsError('Rollback disabled', 'OPERATION_ERROR');
    }

    const artifact = this.artifacts.get(id);
    if (!artifact || artifact.events.length === 0) {
      return null;
    }
    this.assertGovernanceAccess(artifact.kind, actor);

    const lastEvent = artifact.events[artifact.events.length - 1]!;
    if (lastEvent.type === 'admit') {
      // Full removal
      return this.remove(id, actor);
    }

    // Revert to previous status
    const now = this.clock.now();
    const event: AdmissionEvent = {
      type: 'rollback',
      artifactId: id,
      timestamp: now,
      reason: `Rollback: ${lastEvent.reason}`,
      actor,
      previousStatus: artifact.status,
      newStatus: lastEvent.previousStatus,
      metadata: { rolledBackEvent: lastEvent.type },
    };

    this.applyEvent(event);
    return this.artifacts.get(id) ?? null;
  }

  /** Remove artifact completely. */
  remove(id: string, actor = 'system'): Artifact | null {
    const artifact = this.artifacts.get(id);
    if (!artifact) {
      return null;
    }
    this.assertGovernanceAccess(artifact.kind, actor);

    const now = this.clock.now();
    const event: AdmissionEvent = {
      type: 'retire',
      artifactId: id,
      timestamp: now,
      reason: 'Removed',
      actor,
      previousStatus: artifact.status,
      newStatus: 'retired',
      metadata: { removed: true },
    };

    this.applyEvent(event);
    return artifact;
  }

  /** Quarantine an artifact. */
  quarantine(id: string, reason: string, actor = 'system'): Artifact | null {
    const artifact = this.artifacts.get(id);
    if (!artifact || artifact.status === 'quarantined') {
      return null;
    }
    this.assertGovernanceAccess(artifact.kind, actor);

    const now = this.clock.now();
    const event: AdmissionEvent = {
      type: 'quarantine',
      artifactId: id,
      timestamp: now,
      reason,
      actor,
      previousStatus: artifact.status,
      newStatus: 'quarantined',
      metadata: {},
    };

    this.applyEvent(event);
    return this.artifacts.get(id) ?? null;
  }

  /** Promote from demoted/quarantined to admitted. */
  promote(id: string, reason: string, actor = 'system'): Artifact | null {
    const artifact = this.artifacts.get(id);
    if (!artifact || (artifact.status !== 'demoted' && artifact.status !== 'quarantined')) {
      return null;
    }
    this.assertGovernanceAccess(artifact.kind, actor);

    const now = this.clock.now();
    const event: AdmissionEvent = {
      type: 'promote',
      artifactId: id,
      timestamp: now,
      reason,
      actor,
      previousStatus: artifact.status,
      newStatus: 'admitted',
      metadata: {},
    };

    this.applyEvent(event);
    return this.artifacts.get(id) ?? null;
  }

  /**
   * Versioned update of a protected artifact (governance-only, the absorbed
   * `GovernanceArtifactRegistry.update` capability): replaces the payload
   * truth and increments the version as one fold event. Identity-kind
   * standing aliases the new payload; separate standing is untouched.
   */
  updateProtected(
    id: string,
    payloadTruth: TruthValue,
    actor: GovernanceActor,
    reason = 'Governance update'
  ): Artifact {
    const artifact = this.artifacts.get(id);
    if (!artifact) {
      throw new SenarsError(`Artifact ${id} not found`, 'OPERATION_ERROR', { artifactId: id });
    }
    this.assertGovernanceAccess(artifact.kind, actor);
    const event: AdmissionEvent = {
      type: 'update',
      artifactId: id,
      timestamp: this.clock.now(),
      reason,
      actor,
      previousStatus: artifact.status,
      newStatus: artifact.status,
      metadata: { payloadTruth, version: artifact.version + 1 },
    };
    this.applyEvent(event);
    return this.artifacts.get(id)!;
  }

  /**
   * Revise an artifact's standing from mined outcomes (S4.1): folds the
   * outcomes into the current standing as one `standing` event, then applies
   * the policy thresholds with hysteresis — demote below `demoteBelow`,
   * revert (remove the admission) below `revertBelow`, promote back above
   * `demoteBelow + hysteresis`. Protected rows never move here (governance
   * actors only, by design). Returns the artifact, or null when absent/reverted.
   */
  reviseStanding(
    id: string,
    outcomes: readonly StandingOutcome[],
    deps: StandingDeps,
    policyName: StandingPolicyName = 'outcome-evidence-v1'
  ): Artifact | null {
    const artifact = this.artifacts.get(id);
    if (!artifact) return null;
    const policy = standingPolicy(policyName);
    const next = foldStanding(artifact.standing, outcomes, id, deps);
    if (next.f === artifact.standing.f && next.c === artifact.standing.c) return artifact;

    const event: AdmissionEvent = {
      type: 'standing',
      artifactId: id,
      timestamp: this.clock.now(),
      reason: 'Outcome evidence revised standing',
      actor: 'standing-fold',
      previousStatus: artifact.status,
      newStatus: artifact.status,
      metadata: { standing: next, policy: policyName },
    };
    this.applyEvent(event);

    const updated = this.artifacts.get(id);
    if (!updated || updated.protected) return updated ?? null;
    // Thresholds key on standing frequency (the success estimate revision
    // moves); confidence only grows with evidence and decays at query time.
    if (updated.standing.f < policy.revertBelow && updated.status !== 'retired') {
      return this.remove(id, 'standing-fold');
    }
    if (updated.standing.f < policy.demoteBelow && updated.status === 'admitted') {
      this.demote(id, `Standing f=${updated.standing.f} below demote threshold ${policy.demoteBelow}`, 'standing-fold');
    } else if (
      updated.standing.f > policy.demoteBelow + policy.hysteresis &&
      updated.status === 'demoted'
    ) {
      this.promote(id, `Standing recovered above ${policy.demoteBelow + policy.hysteresis}`, 'standing-fold');
    }
    return this.artifacts.get(id) ?? null;
  }

  /** Query-time standing with half-life decay applied (fold state is never mutated). */
  standingAt(
    id: string,
    asOf: number,
    policyName: StandingPolicyName = 'outcome-evidence-v1'
  ): TruthValue | undefined {
    const artifact = this.artifacts.get(id);
    if (!artifact) return undefined;
    const policy = standingPolicy(policyName);
    const lastStandingEvent = [...artifact.events].reverse().find((e) => e.type === 'standing');
    const lastAt = lastStandingEvent?.timestamp ?? artifact.createdAt;
    return decayStanding(artifact.standing, asOf, lastAt, policy);
  }

  /** Auto-maintenance: demote/retire based on thresholds. */
  maintain(): { demoted: string[]; retired: string[] } {
    const demoted: string[] = [];
    const retired: string[] = [];

    for (const artifact of this.artifacts.values()) {
      if (artifact.status !== 'admitted') continue;

      // Demote if success rate too low
      if (artifact.metrics.successRate < this.config.demoteThreshold) {
        this.demote(
          artifact.id,
          `Success rate ${artifact.metrics.successRate} below threshold ${this.config.demoteThreshold}`
        );
        demoted.push(artifact.id);
      }

      // Retire if usage too low
      if (artifact.metrics.usageCount < this.config.retireThreshold) {
        this.retire(
          artifact.id,
          `Usage count ${artifact.metrics.usageCount} below threshold ${this.config.retireThreshold}`
        );
        retired.push(artifact.id);
      }
    }

    return { demoted, retired };
  }
}

/** Create a repertoire instance, optionally replaying an admission-event fold. */
export function createRepertoire(
  config?: RepertoireConfig,
  replayEvents?: readonly AdmissionEvent[]
): Repertoire {
  return new Repertoire(config, replayEvents);
}
