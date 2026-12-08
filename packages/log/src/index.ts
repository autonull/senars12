/**
 * EventLog — unified adapter over LogStore.
 *
 * The legacy SqliteEventLog and InMemoryEventLog have been replaced by
 * LogStoreEventLog from @senars/log. This module re-exports the adapter
 * for compatibility.
 */

export {
  createLogStoreEventLog,
  createLogStoreEventLogFromStore,
  InMemoryEventLog,
  LogStoreEventLog,
} from './EventLogAdapter';
export { replayTaskAdmissions } from './EventLogPersistence';
export type {
  CognitiveEvent,
  EventLog,
  EventLogConfig,
  EventLogQuery,
} from './events';
export { createInMemoryLogStore, createLogStore, InMemoryLogStore } from './store';
