import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { createOraclePinStore, type OraclePinStore } from '../../../src/oracles/pins';
import { serializePinKey, deserializePinKey, type PinKey } from '../../../src/kernel/pin-store';

/**
 * Unified PinStore (TODO15 §1.5/S3.2, C44): one file-backed store behind the
 * kernel `PinStorePort` — key-based port calls and the rich args-based API
 * hit the same index; the log-backed and generic duplicates are deleted.
 */
describe('unified PinStore', () => {
  let store: OraclePinStore;
  const dirs: string[] = [];

  const freshStore = async (): Promise<OraclePinStore> => {
    const dir = await mkdtemp(join(tmpdir(), 'senars-pins-'));
    dirs.push(dir);
    store = createOraclePinStore({ dir });
    await store.open();
    return store;
  };

  afterAll(async () => {
    if (store) await store.close();
  });

  const key: PinKey = {
    operation: 'lm.generateText',
    queryDigest: 'abc123',
    provider: 'test-provider',
    version: 'v1',
    context: { temperature: 0.3 },
  };

  it('pins and reads back by port key', async () => {
    const s = await freshStore();
    await s.pin(key, { text: 'hello' });
    expect(s.hasPin(key)).toBe(true);
    await expect(s.getPin(key)).resolves.toEqual({ text: 'hello' });
    await s.close();
  });

  it('rich API and port API interoperate over one index', async () => {
    const s = await freshStore();
    const args = ['prompt-1', { temperature: 0.3 }];
    const digest = s.hashInput(args);
    await s.pin('lm.generateText', digest, 'test-provider', 'v1', { temperature: 0.3 }, 'rich-value');
    // Port read hits the rich-API write (same index + file).
    await expect(
      s.getPin({
        operation: 'lm.generateText',
        queryDigest: digest,
        provider: 'test-provider',
        version: 'v1',
        context: { temperature: 0.3 },
      })
    ).resolves.toBe('rich-value');
    // Rich read hits a port-API write.
    await s.pin(
      { operation: 'engine.z3', queryDigest: 'd2', provider: 'z3', version: undefined, context: undefined },
      'port-value'
    );
    await expect(s.getPin('engine.z3', ['ignored'], 'z3')).resolves.toBeNull(); // digest differs
    expect(s.hasPin({ operation: 'engine.z3', queryDigest: 'd2', provider: 'z3' })).toBe(true);
    await s.close();
  });

  it('getOrPin computes once', async () => {
    const s = await freshStore();
    let calls = 0;
    const compute = async () => {
      calls++;
      return 'computed';
    };
    await expect(
      s.getOrPin('engine.z3', ['q'], 'z3', undefined, undefined, compute)
    ).resolves.toBe('computed');
    await expect(
      s.getOrPin('engine.z3', ['q'], 'z3', undefined, undefined, compute)
    ).resolves.toBe('computed');
    expect(calls).toBe(1);
    await s.close();
  });

  it('pin key serialization round-trips', () => {
    expect(deserializePinKey(serializePinKey(key))).toEqual(key);
    expect(() => deserializePinKey('too-short')).toThrow(/Invalid pin key/);
  });
});
