/** Shared derivation-record lookup for chat and overlay surfaces. */

import type { CognitiveEvent } from '@senars/core';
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
