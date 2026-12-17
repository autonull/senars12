import { createHash } from 'crypto';
import { CognitiveState, CheckpointMetadata, PersistenceOptions } from './types';
import { createEmptyState } from './StateSerializer';

export class StateDeserializer {
  deserialize(data: string | object, options: PersistenceOptions = {}): CognitiveState {
    const state = typeof data === 'string' ? JSON.parse(data) : data;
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

    const expectedChecksum = this.computeChecksum(state);
    if (state.metadata.checksum !== expectedChecksum) {
      throw new Error(`Checksum mismatch: expected ${expectedChecksum}, got ${state.metadata.checksum}`);
    }
  }

  private computeChecksum(state: CognitiveState): string {
    const hash = createHash('sha256');
    const content = JSON.stringify({
      version: state.version,
      timestamp: state.timestamp,
      tenantId: state.tenantId,
      sessionId: state.sessionId,
      subsystems: state.subsystems
    });
    hash.update(content);
    return hash.digest('hex').slice(0, 16);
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
        const baseArray = mergedSubsystems[k] as unknown[] | undefined;
        if (baseArray) {
          mergedSubsystems[k] = this.mergeArrays(baseArray, value as unknown[]) as any;
        } else {
          mergedSubsystems[k] = value as any;
        }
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

  private mergeArrays<T extends { id?: string }>(base: T[], incoming: T[]): T[] {
    const map = new Map<string, T>();
    for (const item of base) {
      const key = item.id ?? JSON.stringify(item);
      map.set(key, item);
    }
    for (const item of incoming) {
      const key = item.id ?? JSON.stringify(item);
      map.set(key, item);
    }
    return Array.from(map.values());
  }

  createBaseState(tenantId: string, sessionId: string): CognitiveState {
    return createEmptyState(tenantId, sessionId);
  }
}