/** Shared derivation-record lookup for chat and overlay surfaces. */

import type { CognitiveEvent } from '@senars/core';
import type { DerivationRecord } from '@senars/schemas/derivation-records';
import {
  type DerivationRecordData,
  type DerivationStepData,
  derivationRecordFromPayload,
} from './block-payload';
import type { TracePayload } from './trace-graph';

export type { DerivationRecordData, DerivationStepData };

/** Newest parsed derivation record in the cognitive event ring. */
export function latestDerivationRecord(
  events: readonly CognitiveEvent[]
): DerivationRecordData | undefined {
  for (let index = events.length - 1; index >= 0; index -= 1) {
    const event = events[index];
    if (event?.type !== 'derivation.record') continue;
    const record = derivationRecordFromPayload(event.payload);
    if (record) return record;
  }
  return undefined;
}

/** The trace-graph payload for a derivation record. */
export const tracePayloadOf = (record: DerivationRecordData): TracePayload => ({
  steps: record.steps,
  goalTerm: record.goalTerm,
  finalTruth: record.finalTruth,
});

/** Honest in-browser verification outcome (TODO34 P3): ✅ only from the verifier. */
export interface DerivationVerification {
  readonly ok: boolean;
  readonly summary: string;
  readonly errors: readonly string[];
}

/**
 * Re-run the standalone derivation verifier in-browser over a projected
 * record. The verifier is loaded lazily (code-split) so its schema graph
 * stays out of the initial bundle. Shape failures are reported as findings,
 * never thrown — an invalid record is a ❌ with reasons, not a crash.
 */
export async function verifyDerivationRecord(
  record: DerivationRecordData
): Promise<DerivationVerification> {
  const { verifyRecord } = await import('@senars/verification/verify-derivation');
  const result = verifyRecord(record as unknown as DerivationRecord);
  return {
    ok: result.ok,
    summary: result.ok
      ? `Verified · ${result.truthVerified} step${result.truthVerified === 1 ? '' : 's'} re-derived${result.truthSkipped ? ` · ${result.truthSkipped} skipped` : ''}`
      : 'Verification failed',
    errors: result.errors,
  };
}

/**
 * Find a derivation record by its derivationId in the cognitive event ring.
 * Scans backwards (newest first) so the most recent record for that ID wins.
 */
export function findDerivationRecord(
  events: readonly CognitiveEvent[],
  derivationId: string
): DerivationRecordData | undefined {
  for (let index = events.length - 1; index >= 0; index -= 1) {
    const event = events[index];
    if (event?.type !== 'derivation.record') continue;
    const record = derivationRecordFromPayload(event.payload);
    if (record?.derivationId === derivationId) return record;
  }
  return undefined;
}

/** Attach the latest proof only when it arrived after the latest user turn. */
export function currentDerivationRecord(
  events: readonly CognitiveEvent[],
  messages: readonly { role: string; timestamp: number }[]
): DerivationRecordData | undefined {
  const record = latestDerivationRecord(events);
  if (!record) return undefined;
  const lastUser = [...messages].reverse().find((message) => message.role === 'user');
  return !lastUser || record.timestamp >= lastUser.timestamp - 1000 ? record : undefined;
}
