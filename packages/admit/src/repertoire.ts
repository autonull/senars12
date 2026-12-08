/**
 * Repertoire — artifact lifecycle for beliefs, skills, faculties, and rules.
 *
 * The repertoire is a fold over its admission events (TODO15 §1.6/S2d): the
 * event stream is the truth, the in-memory indexes are a cache rebuilt by
 * replaying the events through the same `applyEvent` the live operations use.
 * Kinds, statuses, and standing modes are genome vocabulary (single
 * declaration), not local lists.
 */

import {
  ARTIFACT_KINDS,
  ARTIFACT_PROTECTED_KINDS,
  ARTIFACT_STATUSES,
  ARTIFACT_STANDING_MODES,
} from '@senars/generated';
import { SOURCE_QUALITY_CONFIDENCE } from '@senars/schemas/truth';
import { SenarsError } from '@senars/errors/senars-error';
import type { Clock, TimestampMs } from '@senars/kernel/env';
import { createDefaultClock } from '@senars/kernel/env';
import type { Term } from '@senars/terms/kernel-terms';
import { Truth, type TruthValue } from '@senars/kernel/truth';
import { computeTrustProfile, reviseEvidenceVector, type EvidenceVector } from '@senars/kernel/trust';
import {
  decayStanding,
  foldStanding,
  standingPolicy,
  type StandingDeps,
  type StandingOutcome,
  type StandingPolicyName,
} from './standing';
import type { Stamp } from '@senars/kernel/types';

export { ARTIFACT_KINDS, ARTIFACT_STATUSES };

export type ArtifactKind = (typeof ARTIFACT_KINDS)[number];

export type ArtifactStatus = (typeof ARTIFACT_STATUSES)[number];

/** Standing mode of a kind: identity reuses payload truth; separate tracks apart (§1.3). */
export type StandingMode = (typeof ARTIFACT_STANDING_MODES)[ArtifactKind];

/** The standing mode declared for a kind in the genome table. */
export const standingModeOf = (kind: ArtifactKind): StandingMode =>
  ARTIFACT_STANDING_MODES[kind];

/** Protected kinds (genome `ARTIFACT_PROTECTED_KINDS`, C24): governance-owned rows. */
export const isProtectedKind = (kind: ArtifactKind): boolean =>
  (ARTIFACT_PROTECTED_KINDS as readonly string[]).includes(kind);

/** Actors allowed to admit/update protected artifacts (the governance-runner vocab). */
export const GOVERNANCE_ACTORS = ['governance-runner', 'human-governor', 'bootstrap'] as const;
export type GovernanceActor = (typeof GOVERNANCE_ACTORS)[number];

/** Admission event. */
export const ADMISSION_EVENTS = [
  'admit',
  'demote',
  'retire',
  'rollback',
  'quarantine',
  'promote',
  'update',
  'standing',
] as const;

export type AdmissionEventType = (typeof ADMISSION_EVENTS)[number];

/** Admission event record. */
export interface AdmissionEvent {
  /** Event type. */
  type: AdmissionEventType;
  /** Artifact ID. */
  artifactId: string;
  /** Timestamp. */
  timestamp: number;
  /** Reason. */
  reason: string;
  /** Actor (agent/external). */
  actor: string;
  /** Previous status. */
  previousStatus: ArtifactStatus;
  /** New status. */
  newStatus: ArtifactStatus;
  /** Metadata. */
  metadata: Record<string, unknown>;
}

/** Artifact in the repertoire. */
export interface Artifact {
  /** Unique artifact ID. */
  id: string;
  /** Artifact kind. */
  kind: ArtifactKind;
  /** Current status. */
  status: ArtifactStatus;
  /** Protected rows (governance kinds): only governance actors admit/update/remove them. */
  protected: boolean;
  /** Content version (1 at admission, +1 per protected update). */
  version: number;
  /** Term representation. */
  term: Term;
  /** Payload truth — what the artifact asserts (S2d split: never conflated with standing). */
  payloadTruth: TruthValue;
  /**
   * Standing — outcome-tracked belief in the artifact (§1.7). Identity-mode
   * kinds alias `payloadTruth` (one field); separate kinds start from the
   * justification ceiling (see `initialStanding`) and are revised by outcomes.
   */
  standing: TruthValue;
  /**
   * Per-claim evidence vector adopted at admission (S2b): per-kind truth
   * observations revised within kinds only; scalar collapse stays
   * `payloadTruth`/`standing` at query points.
   */
  evidence?: EvidenceVector;
  /** Stamp for provenance. */
  stamp?: Stamp;
  /** Creation timestamp. */
  createdAt: number;
  /** Last modified timestamp. */
  modifiedAt: number;
  /** Admission events history. */
  events: AdmissionEvent[];
  /** Dependencies (artifact IDs). */
  dependencies: string[];
  /** Tags for categorization. */
  tags: string[];
  /** Metrics. */
  metrics: ArtifactMetrics;
}

/** Artifact metrics. */
export interface ArtifactMetrics {
  /** Usage count. */
  usageCount: number;
  /** Success rate. */
  successRate: number;
  /** Average utility. */
  avgUtility: number;
  /** Last used timestamp. */
  lastUsed: number;
  /** Confidence trend. */
  confidenceTrend: number;
}

/** Repertoire configuration. */
export interface RepertoireConfig {
  /** Maximum artifacts per kind. */
  maxPerKind: Partial<Record<ArtifactKind, number>>;
  /** Auto-demote threshold (success rate). */
  demoteThreshold: number;
  /** Auto-retire threshold (usage). */
  retireThreshold: number;
  /** Quarantine on contradiction. */
  quarantineOnContradiction: boolean;
  /** Rollback enabled. */
  rollbackEnabled: boolean;
  /** Clock for deterministic timestamps. */
  clock?: Clock;
}

/** Default repertoire config. */
export const defaultRepertoireConfig: RepertoireConfig = {
  maxPerKind: {
    belief: 10000,
    skill: 1000,
    faculty: 100,
    rule: 5000,
    plan: 500,
    concept: 5000,
  },
  demoteThreshold: 0.3,
  retireThreshold: 100,
  quarantineOnContradiction: true,
  rollbackEnabled: true,
};

/** Repertoire — the artifact registry. */
export class Repertoire {
  private artifacts: Map<string, Artifact> = new Map();
  private byKind: Map<ArtifactKind, Set<string>> = new Map();
  private byStatus: Map<ArtifactStatus, Set<string>> = new Map();
  private events: AdmissionEvent[] = [];
  private config: RepertoireConfig;
  private clock: Clock;

  constructor(
    config: RepertoireConfig = defaultRepertoireConfig,
    replayEvents: readonly AdmissionEvent[] = []
  ) {
    this.config = config;
    this.clock = config.clock ?? createDefaultClock();
    for (const kind of ARTIFACT_KINDS) {
      this.byKind.set(kind, new Set());
    }
    for (const status of ARTIFACT_STATUSES) {
      this.byStatus.set(status, new Set());
    }
    // The fold: replay builds the same indexes the live operations maintain.
    // Usage metrics are volatile counters, not fold state — they restart at zero.
    for (const event of replayEvents) this.applyEvent(event);
  }

  /**
   * Initial standing for a newly admitted artifact. Identity kinds alias the
   * payload truth (one field, §1.3); separate kinds discount payload
   * confidence by the computed trust ceiling of the justification stamp's
   * evidence kinds (unknown kinds ceiling at 0 — unprovenanced ⇒ no standing).
   */
  private initialStanding(kind: ArtifactKind, payloadTruth: TruthValue, stamp?: Stamp): TruthValue {
    if (standingModeOf(kind) === 'identity') return payloadTruth;
    const refs = stamp?.evidenceRefs ?? [];
    const ceiling = refs.length
      ? computeTrustProfile(refs, SOURCE_QUALITY_CONFIDENCE).ceiling
      : 0;
    return Truth.create(payloadTruth.f, payloadTruth.c * ceiling);
  }

  /** Protected rows are governance-owned: non-governance actors are refused loudly. */
  private assertGovernanceAccess(kind: ArtifactKind, actor: string): void {
    if (isProtectedKind(kind) && !(GOVERNANCE_ACTORS as readonly string[]).includes(actor)) {
      throw new SenarsError(
        `Protected artifact kind '${kind}' requires a governance actor, got '${actor}'`,
        'POLICY_VIOLATION',
        { kind, actor }
      );
    }
  }

  /** Fold one admission event into the indexes. The single mutation path — live ops and replay share it. */
  private applyEvent(event: AdmissionEvent): void {
    this.events.push(event);
    if (event.type === 'admit') {
      const kind = event.metadata.kind as ArtifactKind;
      const payloadTruth = event.metadata.payloadTruth as TruthValue;
      const stamp = event.metadata.stamp as Stamp | undefined;
      const priorEvidence = this.artifacts.get(event.artifactId)?.evidence;
      const incomingEvidence = event.metadata.evidence as EvidenceVector | undefined;
      const artifact: Artifact = {
        id: event.artifactId,
        kind,
        status: 'admitted',
        protected: isProtectedKind(kind),
        version: (event.metadata.version as number | undefined) ?? 1,
        term: event.metadata.term as Term,
        payloadTruth,
        standing: this.initialStanding(kind, payloadTruth, stamp),
        evidence: incomingEvidence
          ? Object.entries(incomingEvidence).reduce(
              (acc, [kind, value]) =>
                value === undefined ? acc : reviseEvidenceVector(acc, kind, value),
              priorEvidence ?? {}
            )
          : priorEvidence,
        stamp,
        createdAt: event.timestamp,
        modifiedAt: event.timestamp,
        events: [event],
        dependencies: (event.metadata.dependencies as string[] | undefined) ?? [],
        tags: (event.metadata.tags as string[] | undefined) ?? [],
        metrics: {
          usageCount: 0,
          successRate: 1.0,
          avgUtility: 0,
          lastUsed: event.timestamp,
          confidenceTrend: 0,
        },
      };
      this.artifacts.set(artifact.id, artifact);
      this.byKind.get(kind)?.add(artifact.id);
      this.byStatus.get('admitted')?.add(artifact.id);
      return;
    }
    const artifact = this.artifacts.get(event.artifactId);
    if (!artifact) return;
    if (event.type === 'update') {
      artifact.payloadTruth = event.metadata.payloadTruth as TruthValue;
      if (standingModeOf(artifact.kind) === 'identity') artifact.standing = artifact.payloadTruth;
      artifact.version = event.metadata.version as number;
      artifact.modifiedAt = event.timestamp;
      artifact.events.push(event);
      return;
    }
    if (event.type === 'standing') {
      artifact.standing = event.metadata.standing as TruthValue;
      if (standingModeOf(artifact.kind) === 'identity') artifact.payloadTruth = artifact.standing;
      artifact.modifiedAt = event.timestamp;
      artifact.events.push(event);
      return;
    }
    if (event.type === 'retire' && event.metadata.removed === true) {
      this.artifacts.delete(artifact.id);
      this.byKind.get(artifact.kind)?.delete(artifact.id);
      this.byStatus.get(event.previousStatus)?.delete(artifact.id);
      return;
    }
    artifact.status = event.newStatus;
    artifact.modifiedAt = event.timestamp;
    artifact.events.push(event);
    this.byStatus.get(event.previousStatus)?.delete(artifact.id);
    this.byStatus.get(event.newStatus)?.add(artifact.id);
  }

  /** Get the clock. */
  getClock(): Clock {
    return this.clock;
  }

  /** Get current config. */
  getConfig(): RepertoireConfig {
    return { ...this.config };
  }

  /** Update config. */
  setConfig(config: Partial<RepertoireConfig>): void {
    this.config = { ...this.config, ...config };
  }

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

  /** Get artifact by ID. */
  get(id: string): Artifact | undefined {
    return this.artifacts.get(id);
  }

  /** Check if artifact exists. */
  has(id: string): boolean {
    return this.artifacts.has(id);
  }

  /** Get artifacts by kind. */
  getByKind(kind: ArtifactKind): Artifact[] {
    const ids = this.byKind.get(kind);
    if (!ids) return [];
    return Array.from(ids)
      .map((id) => this.artifacts.get(id)!)
      .filter(Boolean);
  }

  /** Get artifacts by status. */
  getByStatus(status: ArtifactStatus): Artifact[] {
    const ids = this.byStatus.get(status);
    if (!ids) return [];
    return Array.from(ids)
      .map((id) => this.artifacts.get(id)!)
      .filter(Boolean);
  }

  /** Get all artifacts. */
  getAll(): Artifact[] {
    return Array.from(this.artifacts.values());
  }

  /** Get admission events. */
  getEvents(artifactId?: string): AdmissionEvent[] {
    if (artifactId) {
      return this.events.filter((e) => e.artifactId === artifactId);
    }
    return [...this.events];
  }

  /** Record usage. */
  recordUsage(id: string, success: boolean, utility: number): void {
    const artifact = this.artifacts.get(id);
    if (!artifact) return;

    artifact.metrics.usageCount++;
    artifact.metrics.lastUsed = this.clock.now();
    artifact.metrics.avgUtility =
      (artifact.metrics.avgUtility * (artifact.metrics.usageCount - 1) + utility) /
      artifact.metrics.usageCount;
    artifact.metrics.successRate =
      (artifact.metrics.successRate * (artifact.metrics.usageCount - 1) + (success ? 1 : 0)) /
      artifact.metrics.usageCount;
    artifact.metrics.confidenceTrend = artifact.payloadTruth.c - artifact.metrics.successRate;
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

  /** Get statistics. */
  getStats(): RepertoireStats {
    const stats: RepertoireStats = {
      total: this.artifacts.size,
      byKind: {} as Record<ArtifactKind, number>,
      byStatus: {} as Record<ArtifactStatus, number>,
      events: this.events.length,
    };

    for (const kind of ARTIFACT_KINDS) {
      stats.byKind[kind] = this.byKind.get(kind)?.size ?? 0;
    }
    for (const status of ARTIFACT_STATUSES) {
      stats.byStatus[status] = this.byStatus.get(status)?.size ?? 0;
    }

    return stats;
  }
}

/** Repertoire statistics. */
export interface RepertoireStats {
  total: number;
  byKind: Record<ArtifactKind, number>;
  byStatus: Record<ArtifactStatus, number>;
  events: number;
}

/** Create a repertoire instance, optionally replaying an admission-event fold. */
export function createRepertoire(
  config?: RepertoireConfig,
  replayEvents?: readonly AdmissionEvent[]
): Repertoire {
  return new Repertoire(config, replayEvents);
}
