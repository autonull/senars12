/**
 * K10 — Projection Inverse Round-Trip (TODO15 §1.4/S2e follow-up).
 *
 * Cross-logic projection pairs declare their inverses (`inverseOf` on the
 * genome spec): applying the forward spec and then its inverse must return
 * the original term, and confidence may only spend down across the pair
 * (each leg's ceiling applies). A pair whose transforms are not actually
 * inverse is a silent semantics leak between logics — the forward leg
 * rewrites structure the reverse leg cannot restore.
 */
import type { TruthValue } from '@senars/kernel/truth';
import type { LawResult } from './types';

/** One forward+inverse application, as a round-trip harness records it. */
export interface InverseRoundTripRecord {
  readonly forwardSpecId: string;
  readonly inverseSpecId: string;
  /** Serialized original term (engine-canonical form). */
  readonly originalTerm: string;
  /** Serialized term after forward-then-inverse (engine-canonical form). */
  readonly roundTrippedTerm: string;
  readonly originalTruth: TruthValue;
  readonly roundTrippedTruth: TruthValue;
}

const EPS = 1e-9;

/** K10: inverse pairs restore the original term and never mint confidence. */
export function verifyProjectionInverseRoundTrip(
  records: readonly InverseRoundTripRecord[]
): LawResult {
  const fail = (clause: string, record: InverseRoundTripRecord, detail: string): LawResult => ({
    law: 'projection_inverse_roundtrip',
    holds: false,
    counterexample: {
      clause,
      forwardSpecId: record.forwardSpecId,
      inverseSpecId: record.inverseSpecId,
      detail,
    },
    description:
      'K10: forward-then-inverse projection restores the original term; round-tripped confidence ≤ original',
    severity: 'critical',
  });

  for (const record of records) {
    if (record.roundTrippedTerm !== record.originalTerm) {
      return fail(
        'term-restoration',
        record,
        `'${record.originalTerm}' round-trips to '${record.roundTrippedTerm}' via ${record.forwardSpecId} + ${record.inverseSpecId}`
      );
    }
    if (record.roundTrippedTruth.c > record.originalTruth.c + EPS) {
      return fail(
        'confidence',
        record,
        `round-tripped c ${record.roundTrippedTruth.c} exceeds original c ${record.originalTruth.c} — the pair minted confidence`
      );
    }
  }
  return {
    law: 'projection_inverse_roundtrip',
    holds: true,
    description:
      'K10: inverse projection pairs restore the original term without minting confidence',
    severity: 'critical',
  };
}
