import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { computeChecksum } from '@senars/common/persistence';
import {
  CURRENT_STATE_VERSION,
  PersistenceManager,
  createEmptyState,
  type CognitiveState,
} from '@senars/server/persistence';
import { tenantManager } from '@senars/server/tenant/TenantManager';

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

let dataDir: string;
let manager: PersistenceManager;

function subsystemsWithConcept(term: string): CognitiveState['subsystems'] {
  return {
    ...createEmptyState('t', 's').subsystems,
    concepts: [{
      id: `id-${term}`, term, truth: { frequency: 0.5, confidence: 0.5 },
      source: 'test', createdAt: 1, accessCount: 0, lastAccessed: 1,
    }],
  };
}

beforeAll(async () => {
  dataDir = mkdtempSync(join(tmpdir(), 'senars-persistence-'));
  manager = new PersistenceManager({ dataDir, maxCheckpoints: 2, walEnabled: true });
  await manager.initialize();
});

afterAll(() => {
  rmSync(dataDir, { recursive: true, force: true });
});

describe('PersistenceManager save/load', () => {
  it('round-trips a full save through loadState', async () => {
    const { state, metadata } = await manager.saveState('tenant-a', 's1', subsystemsWithConcept('cat'));

    expect(state.version).toBe(CURRENT_STATE_VERSION);
    expect(metadata.version).toBe(CURRENT_STATE_VERSION);
    expect(metadata.subsystems).toContain('concepts');

    const loaded = await manager.loadState('tenant-a', 's1');
    expect(loaded?.subsystems.concepts).toHaveLength(1);
    expect(loaded?.subsystems.concepts[0]?.term).toBe('cat');
    expect(loaded?.metadata.checksum).toBe(state.metadata.checksum);
  });

  it('returns an empty current-version state when nothing was saved', async () => {
    const loaded = await manager.loadState('tenant-never-saved', 's1');
    expect(loaded?.version).toBe(CURRENT_STATE_VERSION);
    expect(loaded?.subsystems.concepts).toEqual([]);
  });

  it('auto-migrates a v1 checkpoint on load', async () => {
    const tenantDir = join(dataDir, 'checkpoints', tenantManager.getNamespacePrefix('tenant-v1').replace(/:/g, '_'));
    mkdirSync(tenantDir, { recursive: true });

    const v1 = createEmptyState('tenant-v1', 's1');
    delete (v1.subsystems as any).focus;
    const v1State: CognitiveState = {
      ...v1, version: 1, timestamp: 123,
      subsystems: { ...subsystemsWithConcept('legacy'), focus: undefined as any },
      metadata: { savedAt: 123, clientVersion: '0.1.0', serverVersion: '0.1.0', checksum: '' },
    };
    v1State.metadata.checksum = computeChecksum(v1State as any);
    writeFileSync(join(tenantDir, 'checkpoint_v1_123.json'), JSON.stringify(v1State));
    const meta = { version: 1, timestamp: 123, tenantId: 'tenant-v1', sessionId: 's1', size: 10, subsystems: [], incremental: false };
    writeFileSync(join(tenantDir, 'metadata.json'), JSON.stringify({ latest: meta, versions: [meta] }));

    const loaded = await manager.loadState('tenant-v1', 's1');
    expect(loaded?.version).toBe(CURRENT_STATE_VERSION);
    expect(loaded?.metadata.migratedFrom).toBe(1);
    expect(loaded?.subsystems.focus).toBeDefined();
    expect(loaded?.subsystems.concepts[0]?.term).toBe('legacy');
  });

  it('saves incremental diffs against the latest checkpoint', async () => {
    await manager.saveState('tenant-inc', 's1', subsystemsWithConcept('base'));
    await delay(5);

    const changed = subsystemsWithConcept('base');
    changed.beliefs = [{
      id: 'b1', proposition: 'sky is blue', truth: { frequency: 1, confidence: 1 },
      evidence: [], createdAt: 1, revisedAt: 1,
    }];
    const { state, metadata } = await manager.saveState('tenant-inc', 's1', changed, { incremental: true, sinceVersion: CURRENT_STATE_VERSION });

    expect(metadata.incremental).toBe(true);
    expect(Object.keys(state.subsystems)).toContain('beliefs');
    expect(Object.keys(state.subsystems)).not.toContain('episodes');
  });

  it('loads incremental state from base checkpoint plus WAL', async () => {
    const loaded = await manager.loadState('tenant-inc', 's1', { incremental: true, sinceVersion: CURRENT_STATE_VERSION });
    expect(loaded?.subsystems.concepts[0]?.term).toBe('base');
  });

  it('prunes checkpoints beyond maxCheckpoints', async () => {
    for (const term of ['one', 'two', 'three']) {
      await manager.saveState('tenant-prune', 's1', subsystemsWithConcept(term));
      await delay(5);
    }
    const dir = join(dataDir, 'checkpoints', tenantManager.getNamespacePrefix('tenant-prune').replace(/:/g, '_'));
    const files = readdirSync(dir).filter((f) => f.startsWith('checkpoint_'));
    expect(files).toHaveLength(2);
  });

  it('flushes buffered WAL entries on close', async () => {
    await manager.saveState('tenant-wal', 's1', subsystemsWithConcept('wal-concept'));
    await manager.close();

    const walDir = join(dataDir, 'wal', tenantManager.getNamespacePrefix('tenant-wal').replace(/:/g, '_'));
    const files = readdirSync(walDir).filter((f) => f.endsWith('.jsonl'));
    expect(files.length).toBeGreaterThan(0);
    const entries = readFileSync(join(walDir, files[0]!), 'utf-8').trim().split('\n').map((l) => JSON.parse(l));
    expect(entries[0].operations.some((op: any) => op.value?.term === 'wal-concept')).toBe(true);
  });
});
