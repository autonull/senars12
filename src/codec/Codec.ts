/**
 * Codec Interface — versioned serialization for all core types.
 *
 * Every core type gets a codec for deterministic, migratable persistence.
 * Codecs are the single serialization path — no inline JSON.stringify calls.
 */

import type { Episode } from '@senars/types/episodic-memory';
import type { Stamp } from '@senars/kernel/stamp';
import type { Truth } from '@senars/kernel/truth';
import type { Concept } from '@senars/memory/concept';
import type { Belief } from '@senars/memory/view';
import type { Term } from '@senars/terms/index';
import type { Task } from '@senars/types/index';

/** Codec interface for any type T. */
export interface Codec<T> {
  /** Serialize value to bytes. */
  serialize(value: T): Uint8Array;
  /** Deserialize bytes to value. */
  deserialize(bytes: Uint8Array): T;
  /** Optional: serialize to human-readable string. */
  toString?(value: T): string;
  /** Optional: deserialize from human-readable string. */
  fromString?(str: string): T;
  /** Schema version for migrations. */
  version: number;
}

/** JSON codec helper — uses JSON for simplicity, can be replaced with CBOR/msgpack. */
export function createJsonCodec<T>(): Codec<T> {
  return {
    serialize: (value: T) => new TextEncoder().encode(JSON.stringify(value)),
    deserialize: (bytes: Uint8Array) => JSON.parse(new TextDecoder().decode(bytes)),
    toString: (value: T) => JSON.stringify(value),
    fromString: (str: string) => JSON.parse(str),
    version: 1,
  };
}

/** Task codec. */
export const TaskCodec: Codec<Task> = createJsonCodec<Task>();

/** Concept codec. */
export const ConceptCodec: Codec<Concept> = createJsonCodec<Concept>();

/** Term codec. */
export const TermCodec: Codec<Term> = createJsonCodec<Term>();

/** Truth codec. */
export const TruthCodec: Codec<Truth> = createJsonCodec<Truth>();

/** Stamp codec. */
export const StampCodec: Codec<Stamp> = createJsonCodec<Stamp>();

/** Belief codec. */
export const BeliefCodec: Codec<Belief> = createJsonCodec<Belief>();

/** Episode codec. */
export const EpisodeCodec: Codec<Episode> = createJsonCodec<Episode>();

/** Codec registry for dynamic codec lookup. */
export class CodecRegistry {
  private readonly codecs = new Map<string, Codec<any>>();

  /** Register a codec by type name. */
  register<T>(typeName: string, codec: Codec<T>): void {
    this.codecs.set(typeName, codec);
  }

  /** Get a codec by type name. */
  get<T>(typeName: string): Codec<T> | undefined {
    return this.codecs.get(typeName);
  }

  /** Check if a codec is registered. */
  has(typeName: string): boolean {
    return this.codecs.has(typeName);
  }

  /** Get all registered type names. */
  getTypeNames(): string[] {
    return Array.from(this.codecs.keys());
  }
}

/** A codec registry pre-loaded with the core codecs (per-instance; TODO15 D10). */
export const createCodecRegistry = (): CodecRegistry => {
  const registry = new CodecRegistry();
  registry.register('Task', TaskCodec);
  registry.register('Concept', ConceptCodec);
  registry.register('Term', TermCodec);
  registry.register('Truth', TruthCodec);
  registry.register('Stamp', StampCodec);
  registry.register('Belief', BeliefCodec);
  registry.register('Episode', EpisodeCodec);
  return registry;
};
