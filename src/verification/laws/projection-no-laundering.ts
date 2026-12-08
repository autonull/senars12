/**
 * K9 — Projection No-Laundering (TODO15 §1.4/S2e).
 *
 * A projection application record is checked against three clauses:
 *
 * 1. **Confidence**: `c_out ≤ ceiling · max(c_in)` — a projection can only
 *    spend confidence down to its declared ceiling, never mint it. (The old
 *    cross-logic engine returned premise truth verbatim under ceilings < 1;
 *    this clause is the regression pin for that laundering.)
 * 2. **Kinds**: output evidence kinds ⊆ input kinds ∪ {`projection-derived:<specId>`}
 *    — a projection may tag its own lineage, never invent another kind.
 * 3. **Independence**: supporting stamps ∩ descendants(claim) = ∅ — evidence
 *    derived from the claim itself cannot support the projection (the
 *    memoized stamp-DAG walk that computes descendants is S2b bench-bounded).
 */
import type { TruthValue } from '@senars/kernel/truth';
import type { LawResult } from './types';

/** One recorded projection application, as the engine emits it for audit. */
export interface ProjectionRecord {
  readonly specId: string;
  /** Declared truth ceiling from the spec's truthParams. */
  readonly ceiling: number;
  readonly premises: readonly { readonly truth: TruthValue }[];
  readonly outputTruth: TruthValue;
  readonly inputKinds: readonly string[];
  readonly outputKinds: readonly string[];
  readonly claimStampId: string;
  readonly supportingStampIds: readonly string[];
  readonly descendantStampIds: readonly string[];
}

const EPS = 1e-9;

/** K9: no projection launders confidence, kinds, or self-evidence. */
export function verifyProjectionNoLaundering(records: readonly ProjectionRecord[]): LawResult {
  const fail = (clause: string, record: ProjectionRecord, detail: string): LawResult => ({
    law: 'projection_no_laundering',
    holds: false,
    counterexample: { clause, specId: record.specId, claimStampId: record.claimStampId, detail },
    description:
      'K9: c_out ≤ ceiling·max(c_in); output kinds ⊆ inputs ∪ {projection-derived:<spec>}; supporting stamps disjoint from claim descendants',
    severity: 'critical',
  });

  for (const record of records) {
    const maxC = record.premises.reduce((m, p) => Math.max(m, p.truth.c), 0);
    if (record.outputTruth.c > record.ceiling * maxC + EPS) {
      return fail(
        'confidence',
        record,
        `c_out ${record.outputTruth.c} exceeds ceiling ${record.ceiling} × max c_in ${maxC}`
      );
    }
    const allowedKinds = new Set([...record.inputKinds, `projection-derived:${record.specId}`]);
    const invented = record.outputKinds.filter((kind) => !allowedKinds.has(kind));
    if (invented.length > 0) {
      return fail('kinds', record, `output kinds not derivable from inputs: ${invented.join(', ')}`);
    }
    const descendants = new Set(record.descendantStampIds);
    const selfEvidence = record.supportingStampIds.filter((id) => descendants.has(id));
    if (selfEvidence.length > 0) {
      return fail(
        'independence',
        record,
        `supporting stamps descend from the claim itself: ${selfEvidence.join(', ')}`
      );
    }
  }

  return {
    law: 'projection_no_laundering',
    holds: true,
    counterexample: undefined,
    description:
      'K9: c_out ≤ ceiling·max(c_in); output kinds ⊆ inputs ∪ {projection-derived:<spec>}; supporting stamps disjoint from claim descendants',
    severity: 'critical',
  };
}
