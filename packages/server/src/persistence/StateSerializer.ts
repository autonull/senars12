import { computeChecksum, type ChecksummableState } from '@senars/common/persistence';
import {
  CURRENT_STATE_VERSION,
  createDefaultSubsystems,
  CognitiveState,
  PersistenceOptions,
  CheckpointMetadata
} from './types';

export class StateSerializer {
  private readonly tenantId: string;
  private readonly sessionId: string;

  constructor(tenantId: string, sessionId: string) {
    this.tenantId = tenantId;
    this.sessionId = sessionId;
  }

  serialize(
    subsystems: CognitiveState['subsystems'],
    options: PersistenceOptions = {}
  ): { state: CognitiveState; metadata: CheckpointMetadata } {
    const timestamp = Date.now();
    const includedSubsystems = options.includeSubsystems ?? Object.keys(subsystems) as (keyof typeof subsystems)[];

    const filteredSubsystems = {} as CognitiveState['subsystems'];
    for (const key of includedSubsystems) {
      if (subsystems[key]) {
        (filteredSubsystems as Record<string, unknown>)[key] = subsystems[key];
      }
    }

    const state: CognitiveState = {
      version: CURRENT_STATE_VERSION,
      timestamp,
      tenantId: this.tenantId,
      sessionId: this.sessionId,
      subsystems: filteredSubsystems,
      metadata: {
        savedAt: timestamp,
        clientVersion: '0.1.0',
        serverVersion: '0.1.0',
        checksum: ''
      }
    };

    state.metadata.checksum = computeChecksum(state as ChecksummableState);

    const metadata: CheckpointMetadata = {
      version: state.version,
      timestamp: state.timestamp,
      tenantId: state.tenantId,
      sessionId: state.sessionId,
      size: JSON.stringify(state).length,
      subsystems: includedSubsystems,
      incremental: options.incremental ?? false,
      parentVersion: options.sinceVersion
    };

    return { state, metadata };
  }

  serializeIncremental(
    subsystems: CognitiveState['subsystems'],
    sinceVersion: number,
    lastCheckpoint: CognitiveState
  ): { state: CognitiveState; metadata: CheckpointMetadata } {
    const timestamp = Date.now();

    const diffSubsystems = {} as CognitiveState['subsystems'];
    for (const [key, value] of Object.entries(subsystems)) {
      const k = key as keyof typeof subsystems;
      if (this.hasChangedSince(value, lastCheckpoint.subsystems[k], sinceVersion)) {
        (diffSubsystems as Record<string, unknown>)[k] = value;
      }
    }

    const state: CognitiveState = {
      version: CURRENT_STATE_VERSION,
      timestamp,
      tenantId: this.tenantId,
      sessionId: this.sessionId,
      subsystems: diffSubsystems,
      metadata: {
        savedAt: timestamp,
        clientVersion: '0.1.0',
        serverVersion: '0.1.0',
        checksum: ''
      }
    };

    state.metadata.checksum = computeChecksum(state as ChecksummableState);

    const metadata: CheckpointMetadata = {
      version: state.version,
      timestamp: state.timestamp,
      tenantId: state.tenantId,
      sessionId: state.sessionId,
      size: JSON.stringify(state).length,
      subsystems: Object.keys(diffSubsystems) as (keyof typeof subsystems)[],
      incremental: true,
      parentVersion: sinceVersion
    };

    return { state, metadata };
  }

  private hasChangedSince<T>(current: T, previous: T | undefined, sinceVersion: number): boolean {
    if (!previous) return true;
    if (sinceVersion === 0) return true;
    return JSON.stringify(current) !== JSON.stringify(previous);
  }
}

export function createEmptyState(tenantId: string, sessionId: string): CognitiveState {
  const now = Date.now();
  return {
    version: CURRENT_STATE_VERSION,
    timestamp: now,
    tenantId,
    sessionId,
    subsystems: createDefaultSubsystems(now),
    metadata: {
      savedAt: now,
      clientVersion: '0.1.0',
      serverVersion: '0.1.0',
      checksum: ''
    }
  };
}
