/**
 * Repertoire store — event-fold state, indexes, and query helpers shared by
 * the public repertoire facade and lifecycle operations.
 */

import { ARTIFACT_KINDS, ARTIFACT_STATUSES } from '@senars/generated';
import { SOURCE_QUALITY_CONFIDENCE } from '@senars/schemas/truth';
import { SenarsError } from '@senars/errors/senars-error';
import type { Clock } from '@senars/kernel/env';
import { createDefaultClock } from '@senars/kernel/env';
import type { Term } from '@senars/terms/kernel-terms';
import { Truth, type TruthValue } from '@senars/kernel/truth';
import { computeTrustProfile, reviseEvidenceVector, type EvidenceVector } from '@senars/kernel/trust';
import type { Stamp } from '@senars/kernel/types';
import {
  GOVERNANCE_ACTORS,
  defaultRepertoireConfig,
  isProtectedKind,
  standingModeOf,
  type AdmissionEvent,
  type Artifact,
  type ArtifactKind,
  type ArtifactStatus,
  type RepertoireConfig,
  type RepertoireStats,
} from './repertoire-types';

export class RepertoireStore {
  protected artifacts: Map<string, Artifact> = new Map();
  protected byKind: Map<ArtifactKind, Set<string>> = new Map();
  protected byStatus: Map<ArtifactStatus, Set<string>> = new Map();
  protected events: AdmissionEvent[] = [];
  protected config: RepertoireConfig;
  protected clock: Clock;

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
  protected assertGovernanceAccess(kind: ArtifactKind, actor: string): void {
    if (isProtectedKind(kind) && !(GOVERNANCE_ACTORS as readonly string[]).includes(actor)) {
      throw new SenarsError(
        `Protected artifact kind '${kind}' requires a governance actor, got '${actor}'`,
        'POLICY_VIOLATION',
        { kind, actor }
      );
    }
  }

  /** Fold one admission event into the indexes. The single mutation path — live ops and replay share it. */
  protected applyEvent(event: AdmissionEvent): void {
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
