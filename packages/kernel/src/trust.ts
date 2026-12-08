/**
 * Kernel Trust — computed trust profiles from stamp evidence (TODO15 §1.4/S2b).
 *
 * Trust is never asserted by a proposer: it is *computed* from the evidence
 * kinds on the claim's stamps, through a caller-supplied trust table
 * (loaded data — the kernel owns the composition, never the values), along
 * any projection chain ceilings (each ≤ 1, so trust can only decrease).
 *
 * Unknown kinds ceiling at 0 (fail-closed): evidence the table does not
 * name earns no trust.
 */
import { Truth } from './truth';
import type { EvidenceRef, TruthValue } from './types';

export type TrustCollapse = 'min' | 'revision';

export interface TrustProfile {
  /** Scalar trust ceiling for admission stage-2 checks. */
  readonly ceiling: number;
  /** Per-kind effective ceilings (table × chain), before collapse. */
  readonly perKind: Readonly<Record<string, number>>;
}

export interface TrustOptions {
  /** Projection-chain confidence ceilings, multiplied in (each ≤ 1). */
  chainCeilings?: readonly number[];
  /** Collapse mode (default `min` — the conservative reading). */
  collapse?: TrustCollapse;
  /** Per-kind truth values for `revision` collapse. */
  values?: EvidenceVector;
}

/**
 * EvidenceVector (TODO15 §1.4/S2b): per-claim truth, partitioned by evidence
 * kind. Revision happens *within* a kind only — evidence of one kind never
 * moves another kind's value; kinds combine only at a declared collapse
 * point (`computeTrustProfile`, per the class row's `collapseRule`).
 */
export type EvidenceVector = Readonly<Partial<Record<string, TruthValue>>>;

/** Fold one observation into its own kind's slot; every other kind is untouched. */
export function reviseEvidenceVector(
  vector: EvidenceVector,
  kind: string,
  value: TruthValue
): EvidenceVector {
  const existing = vector[kind];
  return { ...vector, [kind]: existing ? Truth.revision(existing, value) : value };
}

/**
 * Compose a trust profile from evidence refs + a trust table.
 * `perKind[kind] = table[kind] × Π chainCeilings` (unknown kinds → 0).
 */
export function computeTrustProfile(
  refs: readonly EvidenceRef[],
  table: Readonly<Record<string, number>>,
  options: TrustOptions = {}
): TrustProfile {
  const chain = (options.chainCeilings ?? []).reduce((acc, c) => acc * c, 1);
  const perKind: Record<string, number> = {};
  for (const ref of refs) {
    perKind[ref.kind] = (table[ref.kind] ?? 0) * chain;
  }
  const kinds = Object.keys(perKind);
  if (kinds.length === 0) return { ceiling: 0, perKind };
  if ((options.collapse ?? 'min') === 'revision' && options.values) {
    let acc = Truth.create(0.5, 0);
    for (const kind of kinds) {
      const v = options.values[kind];
      if (!v) continue;
      acc = Truth.revision(acc, Truth.create(v.f, v.c * perKind[kind]!));
    }
    return { ceiling: acc.c, perKind };
  }
  return { ceiling: Math.min(...kinds.map((k) => perKind[k]!)), perKind };
}
