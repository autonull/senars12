/**
 * Log topics (TODO15 §1.8/S1.2) — derivation and gate-event durability as
 * stateless functions over the one EventLog, replacing the ledger-store
 * classes. Composition roots own the dedupe state (`seen` sets live beside
 * the store, per instance); the topics themselves are pure read/write
 * patterns over typed log ranges:
 *
 * - derivations: `derivation.accepted` fires + `derivation.record` chains
 * - gates: kernel-engine events routed back to their gate ring by the
 *   causationId gate prefix written at flush time
 */
import { createLogger } from '@senars/util/logger';
import type { DerivationRecorder } from '@senars/rules/impls/recorder';
import type { DerivationRecord, DerivationStep } from '@senars/schemas/index';
import type { CognitiveEvent } from './events';
import { isDerivationAcceptedEvent, isDerivationRecordEvent } from './events';
import type { LogStore } from './store';

const derivationLogger = createLogger({ scope: 'NAR.LogStoreDerivationLedger' });
const gateLogger = createLogger({ scope: 'NAR.LogStoreGateEventLedger' });

// ---------------------------------------------------------------------------
// Derivation topics
// ---------------------------------------------------------------------------

export interface DerivationTopicState {
  readonly seen: Set<string>;
  readonly seenRecords: Set<string>;
}

export function createDerivationTopicState(): DerivationTopicState {
  return { seen: new Set(), seenRecords: new Set() };
}

/** Append every not-yet-written rule fire; returns how many were written. */
export async function flushDerivationFires(
  store: LogStore,
  recorder: DerivationRecorder,
  state: DerivationTopicState
): Promise<number> {
  let appended = 0;
  for (const fire of recorder.fires()) {
    if (state.seen.has(fire.stepId)) continue;
    state.seen.add(fire.stepId);

    const event: CognitiveEvent = {
      type: 'derivation.accepted',
      engine: 'nar',
      timestamp: fire.timestamp ?? Date.now(),
      correlationId: fire.correlationId ?? crypto.randomUUID(),
      causationId: fire.correlationId,
      payload: {
        derivationId: fire.stepId,
        ruleId: fire.ruleId ?? 'unknown',
        ruleCategory: fire.ruleCategory,
        premises: fire.premises ?? [],
        conclusion: fire.conclusion,
        truth: fire.truth,
        premiseTruths: fire.premiseTruths,
        truthFn: fire.truthFn,
        evidenceLineage: fire.evidenceLineage ?? [],
        independenceCheck: fire.independence ?? 'independent',
        cycle: fire.cycle,
      },
    };

    await store.append(event, { ts: event.timestamp });
    appended++;
  }
  return appended;
}

/** Append every not-yet-written completed derivation record; returns how many were written. */
export async function flushDerivationRecords(
  store: LogStore,
  recorder: DerivationRecorder,
  state: DerivationTopicState
): Promise<number> {
  let appended = 0;
  for (const record of recorder.records()) {
    const key = record.derivationId;
    if (state.seenRecords.has(key)) continue;
    state.seenRecords.add(key);

    const event: CognitiveEvent = {
      type: 'derivation.record',
      engine: 'nar',
      timestamp: record.timestamp ?? Date.now(),
      correlationId: crypto.randomUUID(),
      causationId: record.derivationId,
      payload: record,
    };

    await store.append(event, { ts: event.timestamp });
    appended++;
  }
  return appended;
}

async function readTopic(
  store: LogStore,
  predicate: (event: CognitiveEvent) => boolean,
  limit?: number
): Promise<CognitiveEvent[]> {
  const endSeq = store.getLastSeq();
  if (1 > endSeq) return [];
  const entries = await store.readRange(1, endSeq);
  const events = entries.map((e) => e.event).filter(predicate);
  return limit && events.length > limit ? events.slice(-limit) : events;
}

/** Read derivation fires from the log, oldest first. */
export async function readDerivationFires(
  store: LogStore,
  limit?: number
): Promise<CognitiveEvent[]> {
  return readTopic(store, (e) => e.engine === 'nar' && isDerivationAcceptedEvent(e), limit);
}

/** Read completed derivation records from the log, oldest first. */
export async function readDerivationRecords(
  store: LogStore,
  limit?: number
): Promise<CognitiveEvent[]> {
  return readTopic(store, (e) => e.engine === 'nar' && isDerivationRecordEvent(e), limit);
}

/** Replay persisted fires into the recorder's fire ring (CORE.19 C4.3). */
export async function replayDerivationFires(
  store: LogStore,
  recorder: DerivationRecorder,
  state: DerivationTopicState
): Promise<number> {
  const entries = await readDerivationFires(store);
  if (entries.length === 0) return 0;

  const fires: DerivationStep[] = entries.filter(isDerivationAcceptedEvent).map((e) => ({
    stepId: e.payload.derivationId ?? crypto.randomUUID(),
    ruleId: e.payload.ruleId ?? 'unknown',
    ruleCategory: e.payload.ruleCategory ?? 'logic',
    premises: e.payload.premises ?? [],
    conclusion: e.payload.conclusion,
    truth: e.payload.truth,
    truthFn: e.payload.truthFn,
    substitution: undefined,
    premiseTruths: e.payload.premiseTruths,
    evidenceLineage: e.payload.evidenceLineage ?? [],
    independence: e.payload.independenceCheck ?? 'independent',
    cycle: e.payload.cycle,
    correlationId: e.correlationId,
    timestamp: e.timestamp,
  }));

  const restored = recorder.restoreFires(fires);
  for (const entry of entries) {
    if (isDerivationAcceptedEvent(entry) && entry.payload.derivationId) {
      state.seen.add(entry.payload.derivationId);
    }
  }

  if (restored > 0) {
    derivationLogger.info('Replayed the persisted derivation log', { fires: restored });
  }
  return restored;
}

/** Re-seed the completed ring from persisted chains (CORE.19 C3.4). */
export async function replayDerivationRecords(
  store: LogStore,
  recorder: DerivationRecorder
): Promise<number> {
  const entries = await readDerivationRecords(store);
  if (entries.length === 0) return 0;
  const records: DerivationRecord[] = entries.map((e) => e.payload as DerivationRecord);
  const restored = recorder.restoreRecords(records);
  if (restored > 0) {
    derivationLogger.info('Replayed the persisted derivation chains', { chains: restored });
  }
  return restored;
}

// ---------------------------------------------------------------------------
// Gate topics
// ---------------------------------------------------------------------------

export const GATE_LOG_KEYS = ['perception', 'action', 'autonomy', 'reward', 'budget'] as const;
export type GateLogKey = (typeof GATE_LOG_KEYS)[number];

/** One persisted gate event and the ring it came from. */
export interface GateLogEntry {
  gate: GateLogKey;
  event: CognitiveEvent;
}

/** Minimal gate-registry surface the gate topic reads/restores. */
export interface GateLogSource {
  getAllEventLogs(): Record<GateLogKey, ReadonlyArray<CognitiveEvent>>;
  restoreEventLogs(entries: ReadonlyArray<GateLogEntry>): number;
}

export interface GateTopicState {
  /** Events flushed in the current run (prevents re-flushing within the run). */
  readonly flushedKeys: Set<string>;
  /** Events replayed from the log (prevents re-replaying and re-flushing after restart). */
  readonly replayedKeys: Set<string>;
}

export function createGateTopicState(): GateTopicState {
  return { flushedKeys: new Set(), replayedKeys: new Set() };
}

/** Gate event types that kernel gates produce (engine='kernel'). */
const GATE_EVENT_TYPES = new Set([
  'task.admitted',
  'concept.activated',
  'belief.revised',
  'derivation.accepted',
  'shadow.validation.dropped',
  'policy.violation',
  'autonomy.mode.changed',
  'budget.consumed',
  'budget.exhausted',
]);

function gateFromCausationId(
  causationId: string | undefined
): GateLogKey | null {
  if (!causationId) return null;
  const prefix = causationId.split(':')[0];
  return (GATE_LOG_KEYS as readonly string[]).includes(prefix!) ? (prefix as GateLogKey) : null;
}

function gateEventKey(event: CognitiveEvent): string {
  return `${event.correlationId}:${event.type}:${event.timestamp}:${JSON.stringify(event.payload)}`;
}

/** Append every not-yet-written gate event; returns how many were written. */
export async function flushGateEvents(
  store: LogStore,
  registry: GateLogSource,
  state: GateTopicState
): Promise<number> {
  const logs = registry.getAllEventLogs();
  let appended = 0;
  for (const gate of GATE_LOG_KEYS) {
    for (const event of logs[gate]) {
      if (event.engine !== 'kernel') continue;
      const eventKey = gateEventKey(event);
      if (state.replayedKeys.has(eventKey) || state.flushedKeys.has(eventKey)) continue;
      state.flushedKeys.add(eventKey);
      const eventWithGate = {
        ...event,
        id: event.id ?? crypto.randomUUID(),
        causationId: `${gate}:${event.causationId ?? ''}`,
      };
      await store.append(eventWithGate, { ts: event.timestamp });
      appended++;
    }
  }
  return appended;
}

/** Read gate events from the log, oldest first. */
export async function readGateEvents(store: LogStore, limit?: number): Promise<CognitiveEvent[]> {
  return readTopic(store, (e) => e.engine === 'kernel' && GATE_EVENT_TYPES.has(e.type), limit);
}

/** Read gate events with their originating gate ring. */
export async function readGateEventsWithGate(
  store: LogStore,
  limit?: number
): Promise<Array<{ gate: GateLogKey; event: CognitiveEvent }>> {
  const events = await readGateEvents(store);
  const results: Array<{ gate: GateLogKey; event: CognitiveEvent }> = [];
  for (const event of events) {
    const gate = gateFromCausationId(event.causationId);
    if (gate) results.push({ gate, event });
  }
  return limit && results.length > limit ? results.slice(-limit) : results;
}

/** Replay persisted gate events into the registry's rings. */
export async function replayGateEvents(
  store: LogStore,
  registry: GateLogSource,
  state: GateTopicState
): Promise<number> {
  const entries = await readGateEventsWithGate(store);
  const unseen = entries.filter((e) => !state.replayedKeys.has(gateEventKey(e.event)));
  if (unseen.length === 0) return 0;
  const restored = registry.restoreEventLogs(unseen as GateLogEntry[]);
  for (const entry of unseen) state.replayedKeys.add(gateEventKey(entry.event));
  if (restored > 0) {
    gateLogger.info('Replayed the persisted gate log', { events: restored });
  }
  return restored;
}
