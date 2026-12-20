import { describe, expect, it } from 'vitest';
import { computeChecksum } from '@senars/common/persistence';
import {
  CURRENT_STATE_VERSION,
  StateDeserializer,
  StateMigrator,
  StateSerializer,
  createEmptyState,
  getStateVersion,
  migrateState,
  type CognitiveState,
} from '@senars/server/persistence';

function v1State(overrides: Partial<CognitiveState> = {}): CognitiveState {
  const base = createEmptyState('tenant-a', 'session-1');
  const state: CognitiveState = {
    ...base,
    version: 1,
    subsystems: {
      concepts: [{ id: 'c1', term: 'cat', truth: { frequency: 0.9, confidence: 0.8 }, source: 'test', createdAt: 1, accessCount: 0, lastAccessed: 1 }],
      episodes: [],
      beliefs: [],
      skills: [],
      drives: { drives: { competence: { value: 0.5, target: 0.8, decay: 0.01 } }, lastUpdated: 42 } as any,
      rlfp: { policies: {}, rewards: [], explorationRate: 0.1 },
      schemas: { schemas: {}, inductions: [] },
      capabilities: { registered: [], active: [] },
      dialogue: { sessions: [], retrospectives: [] } as any, // v1 lacked reconsolidationQueue
      focus: { attention: [] } as any, // v1 lacked bags
      economy: { budgetAllocations: [], transactions: [] } as any, // v1 lacked voiScores
      kernel: { cycleCount: 3 } as any, // v1 lacked budget/admission/reputation state
    } as CognitiveState['subsystems'],
    metadata: { savedAt: 42, clientVersion: '0.1.0', serverVersion: '0.1.0', checksum: '' },
    ...overrides,
  };
  state.metadata = { ...state.metadata, checksum: computeChecksum(state as any) };
  return state;
}

describe('StateMigrator', () => {
  it('migrates v1 -> current, filling defaults added after v1', () => {
    const migrated = migrateState(v1State());

    expect(migrated.version).toBe(CURRENT_STATE_VERSION);
    expect(migrated.metadata.migratedFrom).toBe(1);
    expect(migrated.subsystems.dialogue.reconsolidationQueue).toEqual([]);
    expect(migrated.subsystems.focus.bags).toEqual([]);
    expect(migrated.subsystems.economy.voiScores).toEqual({});
    expect(migrated.subsystems.kernel.budgetState.total).toBe(0);
    expect(migrated.subsystems.kernel.reputationState.sources).toEqual({});
    // Existing data preserved
    expect(migrated.subsystems.concepts).toHaveLength(1);
    expect(migrated.subsystems.drives.drives.competence.value).toBe(0.5);
    expect(migrated.subsystems.kernel.cycleCount).toBe(3);
    // Checksum recomputed for migrated shape
    expect(migrated.metadata.checksum).toBe(computeChecksum(migrated as any));
  });

  it('migrates pre-versioned (v0) payloads through both steps', () => {
    const v0 = {
      tenantId: 'tenant-a',
      sessionId: 'session-1',
      timestamp: 7,
      subsystems: { concepts: [] },
    };

    const migrated = migrateState(v0);

    expect((migrated as CognitiveState).version).toBe(CURRENT_STATE_VERSION);
    expect((migrated as CognitiveState).metadata.migratedFrom).toBe(0);
    expect((migrated as CognitiveState).subsystems.episodes).toEqual([]);
    expect((migrated as CognitiveState).metadata.checksum).toBe(computeChecksum(migrated as any));
  });

  it('does not mutate the input state', () => {
    const input = v1State();
    const snapshot = JSON.stringify(input);
    migrateState(input);
    expect(JSON.stringify(input)).toBe(snapshot);
  });

  it('passes through states already at target version', () => {
    const current = createEmptyState('t', 's');
    current.metadata.checksum = computeChecksum(current as any);
    expect(migrateState(current)).toBe(current);
  });

  it('rejects states newer than supported and targets beyond current', () => {
    const future = { ...createEmptyState('t', 's'), version: CURRENT_STATE_VERSION + 1 };
    expect(() => migrateState(future)).toThrow(/newer than supported/);
    expect(() => migrateState(createEmptyState('t', 's'), CURRENT_STATE_VERSION + 1)).toThrow(/exceeds supported/);
    expect(() => new StateMigrator().migrate(createEmptyState('t', 's'), 0)).toThrow(/Invalid target/);
  });

  it('reports version 0 for missing or invalid versions', () => {
    expect(getStateVersion({})).toBe(0);
    expect(getStateVersion({ version: 'x' })).toBe(0);
    expect(getStateVersion({ version: 1 })).toBe(1);
  });
});

describe('StateDeserializer auto-migration', () => {
  const deserializer = new StateDeserializer();

  it('deserializes a v1 checkpoint to current version by default', () => {
    const state = deserializer.deserialize(JSON.stringify(v1State()));
    expect(state.version).toBe(CURRENT_STATE_VERSION);
    expect(state.metadata.migratedFrom).toBe(1);
    expect(state.subsystems.focus.bags).toEqual([]);
  });

  it('honors an explicit lower targetVersion without downgrading', () => {
    const state = deserializer.deserialize(v1State(), { targetVersion: 1 });
    expect(state.version).toBe(1);
    expect(state.metadata.migratedFrom).toBeUndefined();
  });

  it('still rejects checksum mismatch on unmigrated current-version states', () => {
    const tampered = createEmptyState('t', 's');
    tampered.metadata.checksum = 'deadbeef';
    expect(() => deserializer.deserialize(tampered)).toThrow(/Checksum mismatch/);
  });

  it('round-trips serializer output at current version', () => {
    const serializer = new StateSerializer('tenant-a', 'session-1');
    const { state } = serializer.serialize(createEmptyState('tenant-a', 'session-1').subsystems);
    expect(state.version).toBe(CURRENT_STATE_VERSION);
    const loaded = deserializer.deserialize(JSON.stringify(state));
    expect(loaded.version).toBe(CURRENT_STATE_VERSION);
    expect(loaded.metadata.migratedFrom).toBeUndefined();
  });
});
