/**
 * Oracle Pins — deterministic pinning for oracle outputs.
 *
 * Pins capture the exact output of non-deterministic operations so that replay is byte-identical.
 * This is the one surviving pin store (C44): it implements the kernel
 * `PinStorePort` key-based API and the richer args-based API engine
 * consumers use, over the same file-backed index.
 */

import { createHash } from 'crypto';
import { promises as fs } from 'fs';
import { join } from 'path';
import type { TimestampMs, UUID } from '@senars/generated/schemas';
import { createLogger } from '@senars/util/logger';
import type { PinKey, PinStorePort } from '@senars/kernel/pin-store';
import type { OracleOperation } from './oracle';
import {
  type OraclePin,
  type OraclePinEntry,
  type OraclePinIndexEntry,
  type OraclePinStoreConfig,
  computeQueryDigest,
  defaultOraclePinStoreConfig,
  generatePinKey,
  serializeIndexKey,
} from './pin-helpers';

const logger = createLogger({ scope: 'oracles:pins' });

export type { OraclePin, OraclePinStoreConfig } from './pin-helpers';
export { defaultOraclePinStoreConfig } from './pin-helpers';
/**
 * Pin store for deterministic replay of oracle calls.
 */
export class OraclePinStore implements PinStorePort {
  private config: OraclePinStoreConfig;
  private index = new Map<string, OraclePinIndexEntry>();
  private currentFile = 0;
  private currentCount = 0;
  private currentFd: fs.FileHandle | null = null;
  private initialized = false;

  constructor(config: Partial<OraclePinStoreConfig> = {}) {
    this.config = { ...defaultOraclePinStoreConfig, ...config };
  }

  /** Initialize the pin store. */
  async open(): Promise<void> {
    if (this.initialized) return;
    await fs.mkdir(this.config.dir, { recursive: true });
    await this.loadIndex();
    await this.openCurrentFile();
    this.initialized = true;
  }

  /** Load existing pins into index. */
  private async loadIndex(): Promise<void> {
    try {
      const files = await fs.readdir(this.config.dir);
      const pinFiles = files.filter((f) => f.startsWith('pins-') && f.endsWith('.jsonl')).sort();

      for (const file of pinFiles) {
        const path = join(this.config.dir, file);
        const content = await fs.readFile(path, 'utf-8');
        const lines = content
          .trim()
          .split('\n')
          .filter((l) => l);

        let offset = 0;
        for (const line of lines) {
          try {
            const pin = JSON.parse(line) as OraclePinEntry;
            const key = serializeIndexKey(
              pin.operation,
              pin.queryDigest,
              pin.provider,
              pin.version,
              pin.context
            );
            this.index.set(key, {
              id: pin.id,
              operation: pin.operation,
              queryDigest: pin.queryDigest,
              provider: pin.provider,
              version: pin.version,
              context: pin.context,
              file,
              offset,
            });
            offset += Buffer.byteLength(line + '\n', 'utf-8');
            this.currentCount++;
          } catch {
            // Skip malformed
          }
        }
      }
      this.currentFile = pinFiles.length;
    } catch {
      // No existing pins
    }
  }

  /** Open current write file. */
  private async openCurrentFile(): Promise<void> {
    const fileName = `pins-${this.currentFile.toString().padStart(4, '0')}.jsonl`;
    const path = join(this.config.dir, fileName);
    this.currentFd = await fs.open(path, 'a');
  }

  /** Compute query digest from args only. */
  hashInput(args: unknown[]): string {
    const json = JSON.stringify(args, (_, v) => (typeof v === 'bigint' ? v.toString() : v));
    return createHash('sha256').update(json).digest('hex').substring(0, 32);
  }

  /** Get or create a pin for an operation. */
  async getOrPin<T>(
    operation: OracleOperation,
    args: unknown[],
    provider: string,
    version: string | undefined,
    context: Record<string, unknown> | undefined,
    compute: () => Promise<T>
  ): Promise<T> {
    await this.open();

    const queryDigest = this.hashInput(args);
    const key = serializeIndexKey(operation, queryDigest, provider, version, context);

    // Check index
    const existing = this.index.get(key);
    if (existing) {
      // Load from file
      const path = join(this.config.dir, existing.file);
      const content = await fs.readFile(path, 'utf-8');
      const lines = content.trim().split('\n');
      for (const line of lines) {
        const pin = JSON.parse(line) as OraclePinEntry<T>;
        if (
          pin.queryDigest === queryDigest &&
          pin.operation === operation &&
          pin.provider === provider &&
          pin.version === version &&
          JSON.stringify(pin.context ?? {}) === JSON.stringify(context ?? {})
        ) {
          return pin.output;
        }
      }
    }

    // Compute and pin
    const output = await compute();
    await this.pin(operation, queryDigest, provider, version, context, output);
    return output;
  }

  /** Store a pin by port key, or by components (rich engine-facing form). */
  async pin(key: PinKey, value: unknown): Promise<void>;
  async pin<T>(
    operation: OracleOperation,
    queryDigest: string,
    provider: string,
    version: string | undefined,
    context: Record<string, unknown> | undefined,
    output: T
  ): Promise<UUID>;
  async pin(...args: unknown[]): Promise<unknown> {
    if (typeof args[0] === 'object' && args[0] !== null) {
      const key = args[0] as PinKey;
      await this.pinRich(
        key.operation as OracleOperation,
        key.queryDigest,
        key.provider,
        key.version,
        key.context,
        args[1]
      );
      return undefined;
    }
    const [operation, queryDigest, provider, version, context, output] = args as [
      OracleOperation,
      string,
      string,
      string | undefined,
      Record<string, unknown> | undefined,
      unknown,
    ];
    return this.pinRich(operation, queryDigest, provider, version, context, output);
  }

  private async pinRich<T>(
    operation: OracleOperation,
    queryDigest: string,
    provider: string,
    version: string | undefined,
    context: Record<string, unknown> | undefined,
    output: T
  ): Promise<UUID> {
    await this.open();

    if (this.currentFd === null) await this.openCurrentFile();

    const id = crypto.randomUUID();
    const pin: OraclePinEntry<T> = {
      id,
      operation,
      queryDigest,
      provider,
      version,
      context,
      output,
      ts: Date.now() as TimestampMs,
      schemaVersion: 1,
    };

    const line = JSON.stringify(pin) + '\n';
    const buffer = Buffer.from(line, 'utf-8');
    await this.currentFd!.write(buffer);
    this.currentCount++;

    const key = serializeIndexKey(operation, queryDigest, provider, version, context);
    this.index.set(key, {
      id,
      operation,
      queryDigest,
      provider,
      version,
      context,
      file: `pins-${this.currentFile.toString().padStart(4, '0')}.jsonl`,
      offset: 0,
    });

    if (this.currentCount >= this.config.maxPinsPerFile) {
      await this.currentFd!.close();
      this.currentFile++;
      this.currentCount = 0;
      await this.openCurrentFile();
    }

    return id;
  }

  /** Check if a pin exists, by port key or by components. */
  hasPin(key: PinKey): boolean;
  hasPin(
    operation: OracleOperation,
    args: unknown[],
    provider: string,
    version?: string,
    context?: Record<string, unknown>
  ): boolean;
  hasPin(...args: unknown[]): boolean {
    if (typeof args[0] === 'object' && args[0] !== null) {
      const key = args[0] as PinKey;
      return this.index.has(
        serializeIndexKey(
          key.operation as OracleOperation,
          key.queryDigest,
          key.provider,
          key.version,
          key.context
        )
      );
    }
    const [operation, inputArgs, provider, version, context] = args as [
      OracleOperation,
      unknown[],
      string,
      string | undefined,
      Record<string, unknown> | undefined,
    ];
    const queryDigest = this.hashInput(inputArgs);
    const key = serializeIndexKey(operation, queryDigest, provider, version, context);
    return this.index.has(key);
  }

  /** Get a pinned value without computing, by port key or by components. */
  async getPin(key: PinKey): Promise<unknown | null>;
  async getPin<T>(
    operation: OracleOperation,
    args: unknown[],
    provider: string,
    version?: string,
    context?: Record<string, unknown>
  ): Promise<T | null>;
  async getPin(...args: unknown[]): Promise<unknown> {
    if (typeof args[0] === 'object' && args[0] !== null) {
      const key = args[0] as PinKey;
      return this.getByKey(key.operation as OracleOperation, key.queryDigest, key.provider, key.version, key.context);
    }
    const [operation, inputArgs, provider, version, context] = args as [
      OracleOperation,
      unknown[],
      string,
      string | undefined,
      Record<string, unknown> | undefined,
    ];
    return this.getByKey(operation, this.hashInput(inputArgs), provider, version, context);
  }

  private async getByKey(
    operation: OracleOperation,
    queryDigest: string,
    provider: string,
    version: string | undefined,
    context: Record<string, unknown> | undefined
  ): Promise<unknown> {
    const key = serializeIndexKey(operation, queryDigest, provider, version, context);
    const existing = this.index.get(key);
    if (!existing) return null;

    const path = join(this.config.dir, existing.file);
    const content = await fs.readFile(path, 'utf-8');
    for (const line of content.trim().split('\n')) {
      const pin = JSON.parse(line) as OraclePinEntry<unknown>;
      if (
        pin.queryDigest === queryDigest &&
        pin.operation === operation &&
        pin.provider === provider &&
        pin.version === version &&
        JSON.stringify(pin.context ?? {}) === JSON.stringify(context ?? {})
      ) {
        return pin.output;
      }
    }
    return null;
  }

  /** Get all pins for an operation. */
  async getPinsForOperation<T>(operation: OracleOperation): Promise<OraclePin<T>[]> {
    const results: OraclePin<T>[] = [];
    for (const [key, entry] of this.index) {
      if (entry.operation === operation) {
        const path = join(this.config.dir, entry.file);
        const content = await fs.readFile(path, 'utf-8');
        for (const line of content.trim().split('\n')) {
          const pin = JSON.parse(line) as OraclePinEntry<T>;
          if (pin.operation === operation) {
            results.push(pin);
          }
        }
      }
    }
    return results;
  }

  /** Close the pin store. */
  async close(): Promise<void> {
    if (this.currentFd !== null) {
      await this.currentFd.close();
      this.currentFd = null;
    }
  }

  /** Get statistics. */
  getStats(): { pins: number; files: number; operations: Set<OracleOperation> } {
    const operations = new Set<OracleOperation>();
    for (const entry of this.index.values()) {
      operations.add(entry.operation);
    }
    return {
      pins: this.index.size,
      files: this.currentFile + 1,
      operations,
    };
  }
}

/** Create a pin store. */
export function createOraclePinStore(config?: Partial<OraclePinStoreConfig>): OraclePinStore {
  return new OraclePinStore(config);
}

/**
 * Pinning decorator for class methods.
 * Usage: @oraclePin('operation-name', 'provider', 'version', context) async method(...args) { ... }
 */
export function oraclePin(
  operation: OracleOperation,
  provider: string,
  version?: string,
  context?: Record<string, unknown>
) {
  return (
    target: Object,
    propertyKey: string | symbol,
    descriptor: TypedPropertyDescriptor<(...args: unknown[]) => Promise<unknown>>
  ) => {
    const originalMethod = descriptor.value!;
    const store = createOraclePinStore();
    let initialized = false;

    descriptor.value = async function (...args: unknown[]) {
      if (!initialized) {
        await store.open();
        initialized = true;
      }
      return store.getOrPin(operation, args, provider, version, context, () =>
        originalMethod.apply(this, args)
      );
    };

    return descriptor;
  };
}

/** Higher-order function to pin a function. */
export function withOraclePin<T extends (...args: unknown[]) => Promise<unknown>>(
  fn: T,
  operation: OracleOperation,
  provider: string,
  version: string | undefined,
  context: Record<string, unknown> | undefined,
  store: OraclePinStore
): T {
  return (async (...args: unknown[]) => {
    return store.getOrPin(operation, args, provider, version, context, () => fn(...args));
  }) as T;
}

/**
 * Replay-pinned function: during replay, returns pinned value; during live, computes and pins.
 */
export function createReplayOraclePinned<T extends (...args: unknown[]) => Promise<unknown>>(
  fn: T,
  operation: OracleOperation,
  provider: string,
  version: string | undefined,
  context: Record<string, unknown> | undefined,
  store: OraclePinStore,
  isReplay: boolean
): T {
  return (async (...args: unknown[]) => {
    if (isReplay) {
      const pinned = await store.getPin(operation, args, provider, version, context);
      if (pinned !== null) return pinned;
      logger.warn(`[OraclePin] No pin found for ${operation} during replay, computing`);
    }
    return store.getOrPin(operation, args, provider, version, context, () => fn(...args));
  }) as T;
}
