/** Oracle pin contracts and digest/key helpers. */

import { createHash } from 'crypto';
import { join } from 'path';
import type { TimestampMs, UUID } from '@senars/generated/schemas';
import type { PinKey } from '@senars/kernel/pin-store';
import type { OracleOperation } from './oracle';

/** A pinned value for deterministic replay. */
export interface OraclePin<T = unknown> {
  /** Unique pin ID. */
  id: UUID;
  /** Operation type that was pinned. */
  operation: OracleOperation;
  /** Input hash that produced this output. */
  queryDigest: string;
  /** Provider that fulfilled the call. */
  provider: string;
  /** Model/engine version. */
  version?: string;
  /** Context for pinning/replay. */
  context?: Record<string, unknown>;
  /** The pinned output value. */
  output: T;
  /** When this pin was created. */
  ts: TimestampMs;
  /** Schema version of the output. */
  schemaVersion: number;
}

/** Pin store configuration. */
export interface OraclePinStoreConfig {
  /** Directory for pin files. */
  dir: string;
  /** Maximum pins per file. */
  maxPinsPerFile: number;
  /** Whether to compress pins. */
  compress: boolean;
}

/** Default pin store configuration. */
export const defaultOraclePinStoreConfig: OraclePinStoreConfig = {
  dir: join(process.cwd(), 'data', 'oracle-pins'),
  maxPinsPerFile: 10000,
  compress: false,
};

/** Pin entry for storage. */
export interface OraclePinEntry<T = unknown> extends OraclePin<T> {
  /** Sequence number in the log when this pin was used. */
  logSeq?: number;
}

/** Compute query digest from args. */
export function computeQueryDigest(args: unknown[]): string {
  const json = JSON.stringify(args, (_, v) => (typeof v === 'bigint' ? v.toString() : v));
  return createHash('sha256').update(json).digest('hex').substring(0, 32);
}

/** Generate full pin key from components. */
export function generatePinKey(
  operation: OracleOperation,
  args: unknown[],
  provider: string,
  version?: string,
  context?: Record<string, unknown>
): { queryDigest: string; key: string } {
  const queryDigest = computeQueryDigest(args);
  const serialized = `${operation}:${queryDigest}:${provider}:${version ?? ''}:${JSON.stringify(context ?? {})}`;
  return { queryDigest, key: serialized };
}

/** In-memory pin index. */
export interface OraclePinIndexEntry {
  id: UUID;
  operation: OracleOperation;
  queryDigest: string;
  provider: string;
  version?: string;
  context?: Record<string, unknown>;
  file: string;
  offset: number;
}

/** Serialize pin key components to a string for index lookup. */
export function serializeIndexKey(
  operation: OracleOperation,
  queryDigest: string,
  provider: string,
  version?: string,
  context?: Record<string, unknown>
): string {
  return `${operation}:${queryDigest}:${provider}:${version ?? ''}:${JSON.stringify(context ?? {})}`;
}

