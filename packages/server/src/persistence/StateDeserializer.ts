import { computeChecksum, mergeArraysById, type ChecksummableState } from '@senars/common/persistence';
import { CognitiveState, PersistenceOptions } from './types';
import { createEmptyState } from './StateSerializer';
import { StateMigrator, stateMigrator } from './StateMigrator';

export class StateDeserializer {
  constructor(private readonly migrator: StateMigrator = stateMigrator) {}

  deserialize(data: string | object, options: PersistenceOptions = {}): CognitiveState {
    const raw = typeof data === 'string' ? JSON.parse(data) : data;
    const state = this.migrator.migrate<CognitiveState>(raw, options.targetVersion);
    this.validateState(state);
    return state;
  }

  private validateState(state: CognitiveState): void {
    if (!state.version || state.version < 1) {
      throw new Error('Invalid state version');
    }
    if (!state.tenantId) {
      throw new Error('Missing tenantId in state');
    }
    if (!state.sessionId) {
      throw new Error('Missing sessionId in state');
    }
    if (!state.subsystems) {
      throw new Error('Missing subsystems in state');
    }
    if (!state.metadata || !state.metadata.checksum) {
      throw new Error('Missing metadata or checksum in state');
    }

    const expectedChecksum = computeChecksum(state as ChecksummableState);
    if (state.metadata.checksum !== expectedChecksum) {
      throw new Error(`Checksum mismatch: expected ${expectedChecksum}, got ${state.metadata.checksum}`);
    }
  }

  mergeIncremental(base: CognitiveState, incremental: CognitiveState): CognitiveState {
    if (base.tenantId !== incremental.tenantId) {
      throw new Error('Tenant ID mismatch between base and incremental state');
    }
    if (base.sessionId !== incremental.sessionId) {
      throw new Error('Session ID mismatch between base and incremental state');
    }

    const mergedSubsystems = { ...base.subsystems };
    for (const [key, value] of Object.entries(incremental.subsystems)) {
      const k = key as keyof typeof incremental.subsystems;
      if (value && Array.isArray(value)) {
        const baseArray = (mergedSubsystems[k] as { id?: string }[] | undefined) ?? [];
        mergedSubsystems[k] = mergeArraysById(baseArray, value as { id?: string }[]) as any;
      } else if (value && typeof value === 'object') {
        mergedSubsystems[k] = { ...(mergedSubsystems[k] as object), ...(value as object) } as any;
      } else {
        mergedSubsystems[k] = value as any;
      }
    }

    return {
      ...incremental,
      subsystems: mergedSubsystems,
      metadata: {
        ...incremental.metadata,
        savedAt: Date.now()
      }
    };
  }

  createBaseState(tenantId: string, sessionId: string): CognitiveState {
    return createEmptyState(tenantId, sessionId);
  }
}
