import { describe, expect, it } from 'vitest';
import { computeChecksum, mergeArraysById, mergeObjects } from '@senars/common/persistence';
import {
  StateDeserializer,
  StateSerializer,
  createEmptyState,
  type CognitiveState,
} from '@senars/server/persistence';

describe('array-merge utilities', () => {
  it('mergeArraysById upserts by id, incoming wins', () => {
    const base = [{ id: 'a', v: 1 }, { id: 'b', v: 2 }];
    const merged = mergeArraysById(base, [{ id: 'b', v: 20 }, { id: 'c', v: 3 }]);
    expect(merged).toEqual([{ id: 'a', v: 1 }, { id: 'b', v: 20 }, { id: 'c', v: 3 }]);
  });

  it('mergeArraysById falls back to JSON identity for id-less items', () => {
    const merged = mergeArraysById([{ v: 1 }], [{ v: 1 }, { v: 2 }]);
    expect(merged).toHaveLength(2);
  });

  it('mergeObjects shallow-overrides base keys', () => {
    expect(mergeObjects({ a: 1, b: 2 }, { b: 3 })).toEqual({ a: 1, b: 3 });
  });

  it('computeChecksum is deterministic and content-sensitive', () => {
    const state = createEmptyState('t', 's');
    const a = computeChecksum(state as any);
    expect(computeChecksum(state as any)).toBe(a);
    const changed = { ...state, subsystems: { ...state.subsystems, concepts: [{ id: 'x' }] } };
    expect(computeChecksum(changed as any)).not.toBe(a);
  });
});

describe('StateSerializer incremental', () => {
  it('serializeIncremental emits only changed subsystems with a valid checksum', () => {
    const serializer = new StateSerializer('t', 's');
    const base = createEmptyState('t', 's');
    const changed: CognitiveState['subsystems'] = {
      ...base.subsystems,
      concepts: [{
        id: 'c1', term: 'dog', truth: { frequency: 0.5, confidence: 0.5 },
        source: 'test', createdAt: 1, accessCount: 0, lastAccessed: 1,
      }],
    };

    const { state, metadata } = serializer.serializeIncremental(changed, 1, base);
    expect(metadata.incremental).toBe(true);
    expect(Object.keys(state.subsystems)).toEqual(['concepts']);
    // Round-trips through the deserializer (checksum valid).
    expect(new StateDeserializer().deserialize(state).subsystems.concepts).toHaveLength(1);
  });

  it('serializeIncremental with sinceVersion 0 marks everything changed', () => {
    const serializer = new StateSerializer('t', 's');
    const base = createEmptyState('t', 's');
    const { state } = serializer.serializeIncremental(base.subsystems, 0, base);
    expect(Object.keys(state.subsystems).length).toBeGreaterThan(1);
  });
});

describe('serialize → deserialize round-trip', () => {
  const serializer = new StateSerializer('tenant-a', 'session-1');
  const deserializer = new StateDeserializer();

  const populatedState = () => {
    const base = createEmptyState('tenant-a', 'session-1');
    base.subsystems = {
      ...base.subsystems,
      concepts: [{
        id: 'c1', term: 'dog', truth: { frequency: 0.5, confidence: 0.5 },
        source: 'test', createdAt: 1, accessCount: 0, lastAccessed: 1,
      }],
    };
    return base;
  };

  it('round-trips a populated state through object and JSON-string forms', () => {
    const { state } = serializer.serialize(populatedState().subsystems);
    for (const input of [state, JSON.stringify(state)]) {
      const restored = deserializer.deserialize(input);
      expect(restored.tenantId).toBe('tenant-a');
      expect(restored.sessionId).toBe('session-1');
      expect(restored.subsystems.concepts).toEqual(state.subsystems.concepts);
    }
  });

  it('round-trips only the requested subsystems when filtering', () => {
    const { state, metadata } = serializer.serialize(populatedState().subsystems, {
      includeSubsystems: ['concepts'],
    });
    expect(metadata.subsystems).toEqual(['concepts']);
    const restored = deserializer.deserialize(state);
    expect(Object.keys(restored.subsystems)).toEqual(['concepts']);
  });

  it('rejects tampered payloads on checksum mismatch', () => {
    const { state } = serializer.serialize(populatedState().subsystems);
    const tampered = {
      ...state,
      tenantId: 'tenant-b',
      subsystems: { ...state.subsystems, concepts: [] },
    };
    expect(() => deserializer.deserialize(tampered)).toThrow(/Checksum mismatch/);
    expect(() => deserializer.deserialize(JSON.stringify(tampered))).toThrow(/Checksum mismatch/);
  });
});

describe('StateDeserializer.mergeIncremental', () => {
  const deserializer = new StateDeserializer();

  function stateWith(concepts: CognitiveState['subsystems']['concepts']): CognitiveState {
    const s = createEmptyState('t', 's');
    s.subsystems = { ...s.subsystems, concepts };
    s.metadata = { ...s.metadata, checksum: computeChecksum(s as any) };
    return s;
  }

  const concept = (id: string, term: string) => ({
    id, term, truth: { frequency: 0.5, confidence: 0.5 }, source: 'test', createdAt: 1, accessCount: 0, lastAccessed: 1,
  });

  it('merges arrays by id and objects shallowly', () => {
    const base = stateWith([concept('a', 'alpha'), concept('b', 'beta')]);
    const incremental = stateWith([concept('b', 'beta-updated'), concept('c', 'gamma')]);
    incremental.subsystems.drives = { drives: { curiosity: { value: 0.9, target: 1, decay: 0 } }, lastUpdated: 9 };

    const merged = deserializer.mergeIncremental(base, incremental);
    expect(merged.subsystems.concepts.map((c) => c.term)).toEqual(['alpha', 'beta-updated', 'gamma']);
    expect(merged.subsystems.drives.lastUpdated).toBe(9);
  });

  it('rejects tenant/session mismatches', () => {
    const base = stateWith([]);
    const otherTenant = { ...stateWith([]), tenantId: 'other' };
    expect(() => deserializer.mergeIncremental(base, otherTenant)).toThrow(/Tenant ID mismatch/);
    const otherSession = { ...stateWith([]), sessionId: 'elsewhere' };
    expect(() => deserializer.mergeIncremental(base, otherSession)).toThrow(/Session ID mismatch/);
  });

  it('validateState rejects structurally invalid states', () => {
    const valid = stateWith([]);
    const noTenant = { ...valid, tenantId: '' };
    expect(() => deserializer.deserialize(noTenant)).toThrow(/Missing tenantId/);

    const noChecksum = { ...valid, metadata: { ...valid.metadata, checksum: '' } };
    expect(() => deserializer.deserialize(noChecksum)).toThrow(/Missing metadata or checksum/);

    const noVersion = { ...valid, version: 0 };
    // v0 migrates up, filling version — instead assert version field itself survives via migrator default:
    expect(deserializer.deserialize(noVersion).version).toBeGreaterThan(0);
  });
});
