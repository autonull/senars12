import { promises as fs } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { StateSerializer, createEmptyState } from './StateSerializer';
import { StateDeserializer } from './StateDeserializer';
import { CognitiveState, CheckpointMetadata, PersistenceOptions } from './types';
import { tenantManager } from '../tenant/TenantManager';

const __dirname = dirname(fileURLToPath(import.meta.url));

export interface PersistenceConfig {
  dataDir: string;
  maxCheckpoints?: number;
  walEnabled?: boolean;
  snapshotInterval?: number;
}

export interface WalEntry {
  version: number;
  timestamp: number;
  tenantId: string;
  sessionId: string;
  operations: WalOperation[];
}

export interface WalOperation {
  type: 'set' | 'delete' | 'increment';
  subsystem: string;
  key: string;
  value?: unknown;
}

export class PersistenceManager {
  private serializer: StateSerializer;
  private deserializer: StateDeserializer;
  public readonly config: Required<PersistenceConfig>;
  private walBuffer: WalEntry[] = [];
  private lastSnapshotVersion = 0;
  private cycleCount = 0;

  constructor(config: PersistenceConfig) {
    this.config = {
      dataDir: config.dataDir,
      maxCheckpoints: config.maxCheckpoints ?? 100,
      walEnabled: config.walEnabled ?? true,
      snapshotInterval: config.snapshotInterval ?? 100
    };
    this.serializer = new StateSerializer('', '');
    this.deserializer = new StateDeserializer();
  }

  async initialize(): Promise<void> {
    await fs.mkdir(this.config.dataDir, { recursive: true });
    await fs.mkdir(join(this.config.dataDir, 'wal'), { recursive: true });
    await fs.mkdir(join(this.config.dataDir, 'checkpoints'), { recursive: true });
    await fs.mkdir(join(this.config.dataDir, 'tenants'), { recursive: true });
  }

  async saveState(
    tenantId: string,
    sessionId: string,
    subsystems: CognitiveState['subsystems'],
    options: PersistenceOptions = {}
  ): Promise<{ state: CognitiveState; metadata: CheckpointMetadata }> {
    this.serializer = new StateSerializer(tenantId, sessionId);

    let result: { state: CognitiveState; metadata: CheckpointMetadata };

    if (options.incremental && options.sinceVersion) {
      const baseState = await this.loadLatestCheckpoint(tenantId, sessionId);
      if (baseState) {
        result = this.serializer.serializeIncremental(subsystems, options.sinceVersion, baseState);
      } else {
        result = this.serializer.serialize(subsystems, options);
      }
    } else {
      result = this.serializer.serialize(subsystems, options);
    }

    await this.writeCheckpoint(result.state, result.metadata);

    if (this.config.walEnabled) {
      await this.appendToWal(result.metadata, subsystems);
    }

    this.cycleCount++;
    if (this.cycleCount >= this.config.snapshotInterval) {
      await this.createSnapshot(tenantId, sessionId, subsystems);
      this.cycleCount = 0;
    }

    await this.pruneOldCheckpoints(tenantId, sessionId);

    return result;
  }

  async loadState(
    tenantId: string,
    sessionId: string,
    options: PersistenceOptions = {}
  ): Promise<CognitiveState | null> {
    if (options.incremental && options.sinceVersion) {
      return this.loadIncremental(tenantId, sessionId, options.sinceVersion, options);
    }

    const checkpoint = await this.loadLatestCheckpoint(tenantId, sessionId, options);
    if (checkpoint) {
      return checkpoint;
    }

    return createEmptyState(tenantId, sessionId);
  }

  private async loadIncremental(
    tenantId: string,
    sessionId: string,
    sinceVersion: number,
    options: PersistenceOptions = {}
  ): Promise<CognitiveState | null> {
    const base = await this.loadCheckpoint(tenantId, sessionId, sinceVersion, options);
    if (!base) return null;

    const walEntries = await this.readWalSince(tenantId, sessionId, sinceVersion);
    let current = base;

    for (const entry of walEntries) {
      current = this.applyWalEntry(current, entry);
    }

    return current;
  }

  private async writeCheckpoint(state: CognitiveState, metadata: CheckpointMetadata): Promise<void> {
    const tenantDir = join(this.config.dataDir, 'checkpoints', tenantManager.getNamespacePrefix(state.tenantId).replace(/:/g, '_'));
    await fs.mkdir(tenantDir, { recursive: true });

    const filename = `checkpoint_v${state.version}_${state.timestamp}.json`;
    const filepath = join(tenantDir, filename);

    await fs.writeFile(filepath, JSON.stringify(state, null, 2));

    const metaFile = join(tenantDir, 'metadata.json');
    const meta = await this.readMetadata(metaFile);
    meta.latest = metadata;
    meta.versions.push(metadata);
    await fs.writeFile(metaFile, JSON.stringify(meta, null, 2));
  }

  private async loadLatestCheckpoint(tenantId: string, sessionId: string, options: PersistenceOptions = {}): Promise<CognitiveState | null> {
    const tenantDir = join(this.config.dataDir, 'checkpoints', tenantManager.getNamespacePrefix(tenantId).replace(/:/g, '_'));
    const metaFile = join(tenantDir, 'metadata.json');

    try {
      const meta = await this.readMetadata(metaFile);
      if (!meta.latest) return null;

      const filename = `checkpoint_v${meta.latest.version}_${meta.latest.timestamp}.json`;
      const filepath = join(tenantDir, filename);

      const data = await fs.readFile(filepath, 'utf-8');
      return this.deserializer.deserialize(data, options);
    } catch {
      return null;
    }
  }

  private async loadCheckpoint(tenantId: string, sessionId: string, version: number, options: PersistenceOptions = {}): Promise<CognitiveState | null> {
    const tenantDir = join(this.config.dataDir, 'checkpoints', tenantManager.getNamespacePrefix(tenantId).replace(/:/g, '_'));

    try {
      const files = await fs.readdir(tenantDir);
      const checkpointFile = files.find(f => f.includes(`_v${version}_`));
      if (!checkpointFile) return null;

      const filepath = join(tenantDir, checkpointFile);
      const data = await fs.readFile(filepath, 'utf-8');
      return this.deserializer.deserialize(data, options);
    } catch {
      return null;
    }
  }

  private async appendToWal(metadata: CheckpointMetadata, subsystems: CognitiveState['subsystems']): Promise<void> {
    const walDir = join(this.config.dataDir, 'wal', tenantManager.getNamespacePrefix(metadata.tenantId).replace(/:/g, '_'));
    await fs.mkdir(walDir, { recursive: true });

    const operations: WalOperation[] = [];
    for (const [subsystemName, subsystem] of Object.entries(subsystems)) {
      if (Array.isArray(subsystem)) {
        for (const item of subsystem as unknown[]) {
          operations.push({
            type: 'set',
            subsystem: subsystemName,
            key: (item as { id?: string }).id ?? JSON.stringify(item),
            value: item
          });
        }
      }
    }

    const entry: WalEntry = {
      version: metadata.version,
      timestamp: metadata.timestamp,
      tenantId: metadata.tenantId,
      sessionId: metadata.sessionId,
      operations
    };

    this.walBuffer.push(entry);

    if (this.walBuffer.length >= 100) {
      await this.flushWal(walDir);
    }
  }

  private async flushWal(walDir: string): Promise<void> {
    if (this.walBuffer.length === 0) return;

    const filename = `wal_${Date.now()}.jsonl`;
    const filepath = join(walDir, filename);

    const lines = this.walBuffer.map(e => JSON.stringify(e)).join('\n');
    await fs.appendFile(filepath, lines + '\n');

    this.walBuffer = [];
  }

  private async readWalSince(tenantId: string, sessionId: string, sinceVersion: number): Promise<WalEntry[]> {
    const walDir = join(this.config.dataDir, 'wal', tenantManager.getNamespacePrefix(tenantId).replace(/:/g, '_'));

    try {
      const files = await fs.readdir(walDir);
      const entries: WalEntry[] = [];

      for (const file of files.sort()) {
        const filepath = join(walDir, file);
        const content = await fs.readFile(filepath, 'utf-8');
        const lines = content.trim().split('\n').filter(Boolean);

        for (const line of lines) {
          const entry = JSON.parse(line) as WalEntry;
          if (entry.version > sinceVersion && entry.sessionId === sessionId) {
            entries.push(entry);
          }
        }
      }

      return entries.sort((a, b) => a.version - b.version);
    } catch {
      return [];
    }
  }

  private applyWalEntry(state: CognitiveState, entry: WalEntry): CognitiveState {
    const newState = { ...state, subsystems: { ...state.subsystems } };

    for (const op of entry.operations) {
      const subsystem = newState.subsystems[op.subsystem as keyof typeof newState.subsystems];
      if (!subsystem) continue;

      if (Array.isArray(subsystem)) {
        if (op.type === 'set' && op.value) {
          const idx = subsystem.findIndex((item: any) => item.id === op.key);
          if (idx >= 0) {
            subsystem[idx] = op.value as any;
          } else {
            subsystem.push(op.value as any);
          }
        } else if (op.type === 'delete') {
          const idx = subsystem.findIndex((item: any) => item.id === op.key);
          if (idx >= 0) subsystem.splice(idx, 1);
        }
      } else if (typeof subsystem === 'object' && subsystem !== null) {
        if (op.type === 'set' && op.value) {
          (subsystem as unknown as Record<string, unknown>)[op.key] = op.value;
        } else if (op.type === 'delete') {
          delete (subsystem as unknown as Record<string, unknown>)[op.key];
        }
      }
    }

    return newState;
  }

  private async createSnapshot(tenantId: string, sessionId: string, subsystems: CognitiveState['subsystems']): Promise<void> {
    this.serializer = new StateSerializer(tenantId, sessionId);
    const { state, metadata } = this.serializer.serialize(subsystems, { incremental: false });

    const tenantDir = join(this.config.dataDir, 'checkpoints', tenantManager.getNamespacePrefix(tenantId).replace(/:/g, '_'));
    await fs.mkdir(tenantDir, { recursive: true });

    const filename = `snapshot_v${state.version}_${state.timestamp}.json`;
    const filepath = join(tenantDir, filename);

    await fs.writeFile(filepath, JSON.stringify(state, null, 2));
    this.lastSnapshotVersion = state.version;
  }

  private async pruneOldCheckpoints(tenantId: string, sessionId: string): Promise<void> {
    const tenantDir = join(this.config.dataDir, 'checkpoints', tenantManager.getNamespacePrefix(tenantId).replace(/:/g, '_'));

    try {
      const files = await fs.readdir(tenantDir);
      const checkpoints = files
        .filter(f => f.startsWith('checkpoint_') || f.startsWith('snapshot_'))
        .map(f => {
          const match = f.match(/_(v\d+)_(\d+)\.json/);
          return match ? { file: f, version: parseInt(match[1]!.slice(1)), timestamp: parseInt(match[2]!) } : null;
        })
        .filter(Boolean)
        .sort((a, b) => b!.timestamp - a!.timestamp);

      for (let i = this.config.maxCheckpoints; i < checkpoints.length; i++) {
        const cp = checkpoints[i];
        if (cp) {
          await fs.unlink(join(tenantDir, cp.file));
        }
      }
    } catch {
      // Ignore pruning errors
    }
  }

  private async readMetadata(filepath: string): Promise<{ latest: CheckpointMetadata | null; versions: CheckpointMetadata[] }> {
    try {
      const data = await fs.readFile(filepath, 'utf-8');
      return JSON.parse(data);
    } catch {
      return { latest: null, versions: [] };
    }
  }

  async flush(): Promise<void> {
    if (this.walBuffer.length === 0) return;
    const byTenant = new Map<string, WalEntry[]>();
    for (const entry of this.walBuffer) {
      const dir = join(this.config.dataDir, 'wal', tenantManager.getNamespacePrefix(entry.tenantId).replace(/:/g, '_'));
      byTenant.set(dir, [...(byTenant.get(dir) ?? []), entry]);
    }
    const buffered = this.walBuffer;
    for (const [walDir, entries] of byTenant) {
      this.walBuffer = entries;
      await this.flushWal(walDir);
    }
    this.walBuffer = buffered.slice(buffered.length); // flushWal cleared each tenant slice
  }

  async close(): Promise<void> {
    await this.flush();
  }
}

export const persistenceManager = new PersistenceManager({
  dataDir: join(__dirname, '..', '..', '..', 'data', 'persistence')
});