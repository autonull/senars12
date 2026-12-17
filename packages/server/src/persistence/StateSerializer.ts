import { createHash } from 'crypto';
import {
  CognitiveState,
  PersistenceOptions,
  CheckpointMetadata,
  ConceptState,
  EpisodeState,
  BeliefState,
  SkillState,
  DriveState,
  RlFPState,
  SchemaState,
  CapabilityState,
  DialogueState,
  FocusState,
  EconomyState,
  KernelState
} from './types';

export class StateSerializer {
  private version = 1;
  private tenantId: string;
  private sessionId: string;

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
        filteredSubsystems[key] = subsystems[key];
      }
    }

    const state: CognitiveState = {
      version: this.version,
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

    state.metadata.checksum = this.computeChecksum(state);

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
        diffSubsystems[k] = value;
      }
    }

    const state: CognitiveState = {
      version: this.version,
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

    state.metadata.checksum = this.computeChecksum(state);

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
    version: 1,
    timestamp: now,
    tenantId,
    sessionId,
    subsystems: {
      concepts: [],
      episodes: [],
      beliefs: [],
      skills: [],
      drives: { drives: {}, lastUpdated: now },
      rlfp: { policies: {}, rewards: [], explorationRate: 0.1 },
      schemas: { schemas: {}, inductions: [] },
      capabilities: { registered: [], active: [] },
      dialogue: { sessions: [], retrospectives: [], reconsolidationQueue: [] },
      focus: { attention: [], bags: [] },
      economy: { budgetAllocations: [], transactions: [], voiScores: {} },
      kernel: {
        cycleCount: 0,
        budgetState: { total: 0, consumed: 0, remaining: 0, scopes: {} },
        admissionState: { admitted: 0, rejected: 0, threshold: 0, pending: 0 },
        reputationState: { sources: {} }
      }
    },
    metadata: {
      savedAt: now,
      clientVersion: '0.1.0',
      serverVersion: '0.1.0',
      checksum: ''
    }
  };
}