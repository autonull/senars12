/**
 * Repertoire vocabulary — kinds, statuses, standing modes, events, records,
 * configuration, and statistics shared by the repertoire store and lifecycle.
 */

import {
  ARTIFACT_KINDS,
  ARTIFACT_PROTECTED_KINDS,
  ARTIFACT_STATUSES,
  ARTIFACT_STANDING_MODES,
} from '@senars/generated';
import type { Clock } from '@senars/kernel/env';
import type { Term } from '@senars/terms/kernel-terms';
import type { TruthValue } from '@senars/kernel/truth';
import type { EvidenceVector } from '@senars/kernel/trust';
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

/** Repertoire statistics. */
export interface RepertoireStats {
  total: number;
  byKind: Record<ArtifactKind, number>;
  byStatus: Record<ArtifactStatus, number>;
  events: number;
}
