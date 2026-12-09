/**
 * MemoryIndex port conformance (TODO16 §2/C61 disposition).
 *
 * The port's surviving home is `packages/memory/src/MemoryIndex.ts`: the
 * in-memory backend plus this conformance suite. The former factory
 * branches that silently returned the in-memory backend for 'sqlite' /
 * 'vectordb' are deleted — a future durable/vector backend implements the
 * same `MemoryIndex` port and must pass this suite.
 */
import { AssociativeRegistry, type AssociativeMemory } from '@senars/memory/associative';
import { createMemoryIndex, InMemoryIndex, type MemoryIndexBackend as MemoryIndex } from '@senars/memory';
import { termInterner } from '@senars/terms/kernel-terms/intern';
import { describe, expect, it } from 'vitest';

/** Minimal second port implementation: a real link-storing associative memory. */
class MapAssociativeMemory implements AssociativeMemory {
  readonly name = 'links';
  private readonly links = new Map<string, Array<{ term: string; strength: number }>>();

  recall(term: { toString(): string }) {
    return (this.links.get(term.toString()) ?? []).map(({ term: t, strength }) => ({
      term: termInterner.constant(t),
      strength,
    }));
  }

  associate(from: { toString(): string }, to: { toString(): string }, options?: { strength?: number }) {
    const list = this.links.get(from.toString()) ?? [];
    list.push({ term: to.toString(), strength: options?.strength ?? 1 });
    this.links.set(from.toString(), list);
    return true;
  }
}

const conformance = (label: string, make: () => MemoryIndex) => {
  describe(`MemoryIndex port conformance: ${label}`, () => {
    it('stats start at zero and count recorded links + embedding bytes', () => {
      const index = make();
      expect(index.stats()).toMatchObject({ termLinks: 0, embeddingVectors: 0 });

      const a = termInterner.constant('alpha');
      const b = termInterner.constant('beta');
      expect(index.associate('links', a, b, { strength: 0.5 })).toBe(true);
      expect(index.associate('links', a, b)).toBe(true);
      expect(index.stats().termLinks).toBe(2);

      (index as InMemoryIndex).setEmbedding(a, new Float32Array([1, 0]));
      (index as InMemoryIndex).setEmbedding(b, new Float32Array([0, 1]));
      expect(index.stats().embeddingVectors).toBe(2);
      expect(index.stats().memoryUsage).toBe(16);
      expect(index.similarity(a, b)).toBeCloseTo(0);
      expect(index.similarity(a, a)).toBeCloseTo(1);
      expect(index.nearest(a, 1)).toHaveLength(1);
    });

    it('recall degrades to empty for unknown layers/terms, never throws', () => {
      const index = make();
      expect(index.recall('no-such-layer', termInterner.constant('x'))).toEqual([]);
      expect(index.associate('no-such-layer', termInterner.constant('x'), termInterner.constant('y'))).toBe(false);
      expect(index.stats().termLinks).toBe(0);
    });

    it('recall returns recorded associates strongest-seen', () => {
      const index = make();
      const a = termInterner.constant('alpha');
      const b = termInterner.constant('beta');
      index.associate('links', a, b, { strength: 0.7 });
      const hits = index.recall('links', a);
      expect(hits).toHaveLength(1);
      expect(hits[0]?.strength).toBeCloseTo(0.7);
    });
  });
};

conformance('InMemoryIndex via factory', () =>
  createMemoryIndex({
    associativeRegistry: new AssociativeRegistry().register(new MapAssociativeMemory()),
  })
);
conformance('InMemoryIndex direct', () =>
  new InMemoryIndex(
    new AssociativeRegistry().register(new MapAssociativeMemory())
  )
);
