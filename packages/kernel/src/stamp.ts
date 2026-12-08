/**
 * Kernel Stamp — temporal and causal identity for terms (TODO15 §1.4).
 *
 * Stamps provide:
 * - Content-addressed identity: id = hash(parents ‖ derivation ‖ evidenceRefs ‖ height),
 *   recomputable by any verifier from the stamp's own fields
 * - Temporal ordering (timestamp, informational — excluded from the hash)
 * - Causal lineage (parent stamps) and Lamport height (evidential depth)
 * - Typed evidence lineage (`evidenceRefs`): kinds are loaded vocabulary,
 *   the kernel only carries the refs
 */

import { createHash, randomUUID } from 'crypto';
import { SenarsError } from '@senars/errors/senars-error';
import type { Clock } from './env';
import { createDefaultClock } from './env';
import type { EvidenceRef, TimestampMs, UUID } from './types';
import type { Stamp as PublicStamp } from '@senars/terms/impls/Stamp';

export type { EvidenceRef, TimestampMs } from './types';

/** Get current timestamp from clock or default. */
export const nowOf = (clock?: Clock): TimestampMs => (clock ?? createDefaultClock()).now();

/** Stamp for a term/belief. */
export interface Stamp {
  /** Content-addressed identifier (hash of parents/derivation/evidenceRefs/height). */
  readonly id: UUID;
  /** Creation timestamp (milliseconds since epoch; informational, not hashed). */
  readonly ts: TimestampMs;
  /** Parent stamp IDs (causal parents). */
  readonly parents: readonly UUID[];
  /** Rule IDs used in derivation. */
  readonly derivation: readonly string[];
  /** Lamport height: 0 for roots, else 1 + max(parent heights). */
  readonly height: number;
  /** Typed evidence lineage inherited from ancestors (deduplicated). */
  readonly evidenceRefs: readonly EvidenceRef[];
}

const refKey = (r: EvidenceRef): string => `${r.kind}|${r.originId}|${r.via ?? ''}`;

/** Deduplicated union of evidence refs, canonically sorted (hash-stable). */
export const unionEvidenceRefs = (lists: readonly (readonly EvidenceRef[])[]): EvidenceRef[] => {
  const byKey = new Map<string, EvidenceRef>();
  for (const list of lists) for (const ref of list) byKey.set(refKey(ref), ref);
  return [...byKey.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([, r]) => r);
};

/** The content hash that identifies a stamp (recomputable by verifiers). */
export const stampHash = (
  parents: readonly UUID[],
  derivation: readonly string[],
  evidenceRefs: readonly EvidenceRef[],
  height: number
): UUID =>
  createHash('sha256')
    .update(JSON.stringify({ parents, derivation, evidenceRefs, height }))
    .digest('hex') as UUID;

/** Create a new root stamp (observation/axiom). Roots carry their evidence refs;
 *  when none are supplied a fresh `root` origin is synthesized so distinct
 *  observations never collide under the content hash. */
export function createRootStamp(
  options: {
    ts?: TimestampMs;
    ruleId?: string;
    clock?: Clock;
    evidenceRefs?: readonly EvidenceRef[];
  } = {}
): Stamp {
  const evidenceRefs = unionEvidenceRefs([
    options.evidenceRefs?.length ? options.evidenceRefs : [{ kind: 'root', originId: randomUUID() }],
  ]);
  const derivation = options.ruleId ? [options.ruleId] : [];
  return {
    id: stampHash([], derivation, evidenceRefs, 0),
    ts: options.ts ?? nowOf(options.clock),
    parents: [],
    derivation,
    height: 0,
    evidenceRefs,
  };
}

/** Create a derived stamp from parent stamps (height + evidence lineage compose). */
export function createDerivedStamp(
  parents: readonly Stamp[],
  ruleId: string,
  options: {
    ts?: TimestampMs;
    additionalRules?: readonly string[];
    clock?: Clock;
    evidenceRefs?: readonly EvidenceRef[];
  } = {}
): Stamp {
  const parentIds = parents.map((p) => p.id);
  const height = parents.length === 0 ? 0 : Math.max(...parents.map((p) => p.height)) + 1;
  const derivation = [ruleId, ...(options.additionalRules ?? [])];
  const evidenceRefs = unionEvidenceRefs([
    ...parents.map((p) => p.evidenceRefs),
    options.evidenceRefs ?? [],
  ]);

  return {
    id: stampHash(parentIds, derivation, evidenceRefs, height),
    ts: options.ts ?? nowOf(options.clock),
    parents: parentIds,
    derivation,
    height,
    evidenceRefs,
  };
}

/** Create a stamp from parent IDs (for replay/reconstruction). */
export function createStampFromIds(
  parentIds: readonly UUID[],
  ruleId: string,
  height: number,
  options: {
    ts?: TimestampMs;
    additionalRules?: readonly string[];
    clock?: Clock;
    evidenceRefs?: readonly EvidenceRef[];
  } = {}
): Stamp {
  const derivation = [ruleId, ...(options.additionalRules ?? [])];
  const evidenceRefs = unionEvidenceRefs([options.evidenceRefs ?? []]);

  return {
    id: stampHash(parentIds, derivation, evidenceRefs, height),
    ts: options.ts ?? nowOf(options.clock),
    parents: parentIds,
    derivation,
    height,
    evidenceRefs,
  };
}

/** Merge multiple stamps (for revision/confluence). */
export function mergeStamps(stamps: readonly Stamp[], ruleId: string, clock?: Clock): Stamp {
  if (stamps.length === 0)
    throw new SenarsError('Cannot merge empty stamp set', 'VALIDATION_ERROR');
  if (stamps.length === 1) return stamps[0]!;

  const allParents = stamps.flatMap((s) => s.parents);
  const uniqueParents = [...new Set(allParents)];
  const height = Math.max(...stamps.map((s) => s.height)) + 1;
  const allDerivations = stamps.flatMap((s) => s.derivation);
  const uniqueDerivations = [...new Set([...allDerivations, ruleId])];
  const evidenceRefs = unionEvidenceRefs(stamps.map((s) => s.evidenceRefs));

  return {
    id: stampHash(uniqueParents, uniqueDerivations, evidenceRefs, height),
    ts: nowOf(clock),
    parents: uniqueParents,
    derivation: uniqueDerivations,
    height,
    evidenceRefs,
  };
}

/** Check if stamp A is causally before stamp B. */
export function isBefore(a: Stamp, b: Stamp): boolean {
  return a.ts < b.ts || (a.ts === b.ts && a.id < b.id);
}

/** Check if stamp A is causally ancestor of stamp B. */
export function isAncestor(
  ancestor: Stamp,
  descendant: Stamp,
  allStamps: Map<UUID, Stamp>
): boolean {
  if (ancestor.id === descendant.id) return false;
  const visited = new Set<UUID>();
  const queue = [...descendant.parents];

  while (queue.length > 0) {
    const id = queue.pop()!;
    if (id === ancestor.id) return true;
    if (visited.has(id)) continue;
    visited.add(id);
    const stamp = allStamps.get(id);
    if (stamp) queue.push(...stamp.parents);
  }
  return false;
}

/** Get the causal chain from a stamp to its roots. */
export function getCausalChain(stamp: Stamp, allStamps: Map<UUID, Stamp>): Stamp[] {
  const chain: Stamp[] = [stamp];
  const visited = new Set<UUID>([stamp.id]);
  let current: Stamp | undefined = stamp;

  while (current && current.parents.length > 0) {
    // For simplicity, follow first parent (could be all parents)
    const parentId = current.parents[0]!;
    if (visited.has(parentId)) break;
    const parent = allStamps.get(parentId);
    if (!parent) break;
    chain.push(parent);
    current = parent;
    visited.add(parentId);
  }

  return chain;
}

/** Get all ancestors of a stamp. */
export function getAncestors(stamp: Stamp, allStamps: Map<UUID, Stamp>): Set<UUID> {
  const ancestors = new Set<UUID>();
  const queue = [...stamp.parents];

  while (queue.length > 0) {
    const id = queue.pop()!;
    if (ancestors.has(id)) continue;
    ancestors.add(id);
    const s = allStamps.get(id);
    if (s) queue.push(...s.parents);
  }

  return ancestors;
}

/** Get common ancestors of two stamps. */
export function getCommonAncestors(a: Stamp, b: Stamp, allStamps: Map<UUID, Stamp>): Set<UUID> {
  const ancestorsA = getAncestors(a, allStamps);
  const ancestorsB = getAncestors(b, allStamps);
  const common = new Set<UUID>();

  for (const id of ancestorsA) {
    if (ancestorsB.has(id)) common.add(id);
  }

  return common;
}

/** Stamp equality. */
export function stampEquals(a: Stamp, b: Stamp): boolean {
  return a.id === b.id;
}

/** Stamp ordering (for sorting). */
export function stampCompare(a: Stamp, b: Stamp): number {
  if (a.ts !== b.ts) return a.ts - b.ts;
  return a.id < b.id ? -1 : 1;
}

/** Format stamp for display. */
export function formatStamp(stamp: Stamp): string {
  const parents = stamp.parents.length > 0 ? ` parents=[${stamp.parents.join(', ')}]` : '';
  const deriv = stamp.derivation.length > 0 ? ` rules=[${stamp.derivation.join(', ')}]` : '';
  return `Stamp(${stamp.id.slice(0, 8)} ts=${stamp.ts} h=${stamp.height}${parents}${deriv})`;
}

/** Stamp store for managing stamp collections. */
export class StampStore {
  private stamps = new Map<UUID, Stamp>();

  /** Add a stamp. */
  add(stamp: Stamp): void {
    this.stamps.set(stamp.id, stamp);
  }

  /** Get a stamp by ID. */
  get(id: UUID): Stamp | undefined {
    return this.stamps.get(id);
  }

  /** Check if stamp exists. */
  has(id: UUID): boolean {
    return this.stamps.has(id);
  }

  /** Get all stamps. */
  getAll(): Stamp[] {
    return Array.from(this.stamps.values());
  }

  /** Get stamps by rule ID. */
  getByRule(ruleId: string): Stamp[] {
    return Array.from(this.stamps.values()).filter((s) => s.derivation.includes(ruleId));
  }

  /** Get root stamps (no parents). */
  getRoots(): Stamp[] {
    return Array.from(this.stamps.values()).filter((s) => s.parents.length === 0);
  }

  /** Get stamps by Lamport height. */
  getByHeight(height: number): Stamp[] {
    return Array.from(this.stamps.values()).filter((s) => s.height === height);
  }

  /** Get causal cone (stamp + all descendants). */
  getCausalCone(stampId: UUID): Stamp[] {
    const cone: Stamp[] = [];
    const stamp = this.stamps.get(stampId);
    if (!stamp) return cone;

    const visited = new Set<UUID>();
    const queue = [stamp];

    while (queue.length > 0) {
      const current = queue.pop()!;
      if (visited.has(current.id)) continue;
      visited.add(current.id);
      cone.push(current);

      // Find children
      for (const s of this.stamps.values()) {
        if (s.parents.includes(current.id) && !visited.has(s.id)) {
          queue.push(s);
        }
      }
    }

    return cone;
  }

  /** Clear store. */
  clear(): void {
    this.stamps.clear();
  }

  /** Size of store. */
  size(): number {
    return this.stamps.size;
  }
}

/** Create a new stamp store. */
export function createStampStore(): StampStore {
  return new StampStore();
}

/** Reconstruct stamps from log entries (for replay). */
export interface LogEntryWithStamp {
  seq: number;
  stamp: Stamp;
  termId: UUID;
}

export function reconstructStampsFromLog(
  entries: LogEntryWithStamp[],
  ruleIdExtractor: (entry: LogEntryWithStamp) => string | undefined
): Map<UUID, Stamp> {
  const store = new Map<UUID, Stamp>();

  for (const entry of entries) {
    const ruleId = ruleIdExtractor(entry);
    if (!ruleId) continue;

    // For simplicity, assume single parent for now
    // In practice, would need to track premise stamps
    const parentIds = entry.stamp.parents;
    const parentStamps = parentIds
      .map((id) => store.get(id))
      .filter((s): s is Stamp => s !== undefined);

    const newStamp =
      parentStamps.length > 0
        ? createDerivedStamp(parentStamps, ruleId, { ts: entry.stamp.ts })
        : createRootStamp({ ts: entry.stamp.ts, ruleId });

    // Preserve the original ID from log
    const preservedStamp: Stamp = {
      ...newStamp,
      id: entry.stamp.id,
    };

    store.set(preservedStamp.id, preservedStamp);
  }

  return store;
}

/**
 * Trust values for public-Term stamp sources (the twin stamp world's `Source`
 * vocabulary), for boundaries that adapt public stamps at the admission edge.
 * Mirrors the nearest `SOURCE_QUALITY_CONFIDENCE` kinds: INPUT≈PRIMARY,
 * LM≈LLM_PRIOR, EXTERNAL_MCP≈PEER_AGENT, DERIVED≈GENERAL; CONSTITUTION (the
 * genome's own axioms) sits above PRIMARY.
 */
export const PUBLIC_SOURCE_TRUST: Readonly<Record<string, number>> = {
  INPUT: 0.9,
  DERIVED: 0.55,
  CONSTITUTION: 0.95,
  LM: 0.5,
  EXTERNAL_MCP: 0.6,
};

/**
 * Trust value for `shadow` evidence (TODO15 §1.2 stage 4, S4.2 tier): a
 * shadow receipt attests the candidate passed the shadow validation tier
 * (frequency/conflict check against current beliefs; for rules, verifier
 * truth-table coverage) without field exposure. Below PRIMARY/field
 * evidence, above DERIVED; clears every class floor requiring it (the
 * patch row's 0.5 is the highest).
 */
export const SHADOW_EVIDENCE_TRUST = 0.6;

/** Mint a shadow-receipt stamp: evidence that a candidate passed shadow validation. */
export function createShadowStamp(originId: string): Stamp {
  return createRootStamp({ evidenceRefs: [{ kind: 'shadow', originId }] });
}

/**
 * Adapt a public-Term stamp to a kernel stamp at a composition boundary:
 * the stamp's own source becomes its evidence kind and every recorded
 * ancestor contributes a `DERIVED` ref, so the stage-3 trust floor sees the
 * weakest link rather than the claim's own say-so. Direct parents are not
 * recoverable from the ancestor set, so the adapted stamp is a root carrying
 * the full lineage as evidence (height 0 — boundary-local identity, never a
 * federation wire stamp).
 */
export function kernelStampFromPublicStamp(stamp: PublicStamp): Stamp {
  return createRootStamp({
    evidenceRefs: [
      { kind: stamp.source, originId: stamp.id },
      ...stamp.derivations.map((id) => ({ kind: 'DERIVED', originId: id })),
    ],
  });
}
