/**
 * MemoryIndex port — pluggable index backends for term links, embeddings,
 * and recall (TODO16 §2/C61 disposition).
 *
 * The port + the in-memory implementation are the surviving home for the
 * former SQLite/VectorDB stub branches: those branches silently returned
 * the in-memory backend under a false name and are deleted. A durable or
 * vector backend joins by implementing this port (conformance: the
 * port-conformance test in tests/unit) — never by a factory branch that
 * lies about its backend.
 */

import type { Term } from '@senars/terms/index';
import { type Term as KernelTerm, termToJSON } from '@senars/terms/kernel-terms/intern';
import type { AssociativeRegistry, RecallHit, RecallOptions } from './associative';
import { AssociativeRegistry as DefaultAssociativeRegistry } from './associative';
import type { Concept } from './concept';

/** Index statistics. */
export interface IndexStats {
  termLinks: number;
  embeddingVectors: number;
  layers: number;
  memoryUsage: number;
}

/** MemoryIndex abstraction interface. */
export interface MemoryIndex {
  /** Associative recall */
  recall(layer: string, term: Term, options?: RecallOptions): RecallHit[];
  associate(layer: string, from: Term, to: Term, options?: { strength?: number }): boolean;

  /** Embeddings */
  similarity(a: Term, b: Term): number;
  nearest(term: Term, k: number): { term: Term; score: number }[];

  /** Maintenance */
  compact(): Promise<void>;
  stats(): IndexStats;

  /** Get the underlying associative registry */
  getAssociativeRegistry(): AssociativeRegistry;
}

/** In-memory backend implementation (default). */
export class InMemoryIndex implements MemoryIndex {
  private readonly associativeRegistry: AssociativeRegistry;
  private readonly embeddingVectors = new Map<string, { term: Term; vector: Float32Array }>();
  private termLinkCount = 0;

  constructor(associativeRegistry?: AssociativeRegistry) {
    this.associativeRegistry = associativeRegistry ?? new DefaultAssociativeRegistry();
  }

  recall(layer: string, term: Term, options?: RecallOptions): RecallHit[] {
    return this.associativeRegistry.recall(layer, term, options);
  }

  associate(layer: string, from: Term, to: Term, options?: { strength?: number }): boolean {
    const recorded = this.associativeRegistry.associate(layer, from, to, options);
    if (recorded) this.termLinkCount++;
    return recorded;
  }

  similarity(a: Term, b: Term): number {
    const vecA = this.embeddingVectors.get(embeddingKey(a))?.vector;
    const vecB = this.embeddingVectors.get(embeddingKey(b))?.vector;
    if (!vecA || !vecB) return 0;
    return cosineSimilarity(vecA, vecB);
  }

  nearest(term: Term, k: number): { term: Term; score: number }[] {
    const query = this.embeddingVectors.get(embeddingKey(term));
    if (!query) return [];

    const scores: { term: Term; score: number }[] = [];
    for (const [key, entry] of this.embeddingVectors) {
      if (key === embeddingKey(term)) continue;
      scores.push({ term: entry.term, score: cosineSimilarity(query.vector, entry.vector) });
    }

    return scores.sort((a, b) => b.score - a.score).slice(0, k);
  }

  setEmbedding(term: Term, vector: Float32Array): void {
    this.embeddingVectors.set(embeddingKey(term), { term, vector });
  }

  async compact(): Promise<void> {
    // No-op for in-memory
  }

  stats(): IndexStats {
    let embeddingBytes = 0;
    for (const entry of this.embeddingVectors.values()) embeddingBytes += entry.vector.byteLength;
    return {
      termLinks: this.termLinkCount,
      embeddingVectors: this.embeddingVectors.size,
      layers: this.associativeRegistry.names().length,
      memoryUsage: embeddingBytes,
    };
  }

  getAssociativeRegistry(): AssociativeRegistry {
    return this.associativeRegistry;
  }
}

/** Canonical embedding key: interned terms have no `toString`, JSON does. */
const embeddingKey = (term: Term): string =>
  JSON.stringify(termToJSON(term as unknown as KernelTerm));

/** Cosine similarity helper. */
function cosineSimilarity(a: Float32Array, b: Float32Array): number {
  if (a.length === 0 || b.length === 0 || a.length !== b.length) return 0;
  let dot = 0,
    normA = 0,
    normB = 0;
  for (let i = 0; i < a.length; i++) {
    const ai = a[i];
    const bi = b[i];
    if (ai === undefined || bi === undefined) return 0;
    dot += ai * bi;
    normA += ai * ai;
    normB += bi * bi;
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

/** Factory for the in-memory backend; other backends implement the port. */
export function createMemoryIndex(options?: {
  associativeRegistry?: AssociativeRegistry;
}): MemoryIndex {
  return new InMemoryIndex(options?.associativeRegistry);
}
