/**
 * Mission overlays — scoped, expiring weight deltas (TODO15 §1.6/S2d step 5).
 *
 * Absorbed from the deleted governance module onto the repertoire fold: an
 * overlay is a `mission-overlay` artifact whose spec rides on its admit
 * event, so expiry pruning is a fold event (retire), never a side-channel
 * mutation, and the delta queries are pure reads over the fold. There is no
 * overlay registry singleton — the repertoire instance is the registry.
 */
import { Truth } from '@senars/kernel/truth';
import { termParser } from '@senars/terms';
import type { Artifact, Repertoire } from './repertoire';

/** Where an overlay came from (the absorbed governance provenance vocab). */
export type OverlaySource = 'human-mission' | 'learned-policy' | 'self-meta-game' | 'external-governance';

/** A mission overlay spec, carried on the overlay artifact's admit event. */
export interface MissionOverlaySpec {
  readonly missionId: string;
  /** The target this overlay modifies (e.g. 'focus-weight', 'knob-value'). */
  readonly target: string;
  /** The weight delta to apply. */
  readonly delta: number;
  readonly provenance: {
    readonly source: OverlaySource;
    readonly derivationIds?: readonly string[];
    readonly confidence: number;
  };
  readonly scope?: {
    readonly focusIds?: readonly string[];
    readonly componentIds?: readonly string[];
  };
  /** Expiration — overlays must expire. */
  readonly expiresAt: number;
}

/** Admit an overlay artifact to the repertoire. Returns the artifact. */
export function admitOverlay(
  repertoire: Repertoire,
  id: string,
  spec: MissionOverlaySpec,
  actor = 'system'
): Artifact {
  return repertoire.admit(
    id,
    'mission-overlay',
    // Parser yields the public Term; repertoire artifacts carry the kernel-terms twin (§0: barrels unmerged).
    termParser.parse('overlay') as unknown as Artifact['term'],
    Truth.create(1, spec.provenance.confidence),
    undefined,
    [spec.target],
    [],
    actor,
    spec
  );
}

/** The spec carried on an overlay artifact's admit event. */
export function overlaySpecOf(artifact: Artifact): MissionOverlaySpec | undefined {
  const admit = artifact.events.find((e) => e.type === 'admit');
  return admit?.metadata.overlay as MissionOverlaySpec | undefined;
}

export interface OverlayQuery {
  readonly focusId?: string;
  readonly componentId?: string;
}

/** Active (admitted, unexpired) overlays matching target/scope at `now`. */
export function activeOverlays(
  repertoire: Repertoire,
  target: string,
  now: number,
  query: OverlayQuery = {}
): { artifact: Artifact; spec: MissionOverlaySpec }[] {
  const active: { artifact: Artifact; spec: MissionOverlaySpec }[] = [];
  for (const artifact of repertoire.getByKind('mission-overlay')) {
    if (artifact.status !== 'admitted') continue;
    const spec = overlaySpecOf(artifact);
    if (!spec || spec.target !== target || spec.expiresAt <= now) continue;
    if (query.focusId && spec.scope?.focusIds && !spec.scope.focusIds.includes(query.focusId)) continue;
    if (
      query.componentId &&
      spec.scope?.componentIds &&
      !spec.scope.componentIds.includes(query.componentId)
    ) {
      continue;
    }
    active.push({ artifact, spec });
  }
  return active;
}

/** Total active delta for a target (the absorbed `getTotalDelta`). */
export function totalOverlayDelta(
  repertoire: Repertoire,
  target: string,
  now: number,
  query: OverlayQuery = {}
): number {
  return activeOverlays(repertoire, target, now, query).reduce((sum, { spec }) => sum + spec.delta, 0);
}

/** Retire every expired overlay as a fold event. Returns the pruned ids. */
export function pruneExpiredOverlays(
  repertoire: Repertoire,
  now: number,
  actor = 'system'
): string[] {
  const pruned: string[] = [];
  for (const artifact of repertoire.getByKind('mission-overlay')) {
    if (artifact.status !== 'admitted') continue;
    const spec = overlaySpecOf(artifact);
    if (spec && spec.expiresAt <= now) {
      repertoire.retire(artifact.id, `Mission overlay expired at ${spec.expiresAt}`, actor);
      pruned.push(artifact.id);
    }
  }
  return pruned;
}
