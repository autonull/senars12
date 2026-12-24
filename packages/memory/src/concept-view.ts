import type { TermMap, TermMapEntry } from '@senars/terms';
import { selectTopN } from '@senars/util/collections';
import { nextInt, type RandomSource } from '@senars/util/random';
import type { Concept } from './concept';

/** Live entry and priority-order caches over a memory's concept map. */
export class ConceptView {
  #sortedConceptsCache: Concept[] | null = null;
  #sortedConceptsDirty = true;
  #residentEntriesCache: TermMapEntry<Concept>[] | null = null;

  invalidate(): void {
    this.#sortedConceptsDirty = true;
    this.#sortedConceptsCache = null;
    this.#residentEntriesCache = null;
  }

  /**
   * The concept collection's entries, for a full sweep.
   *
   * Read straight off the entries rather than through `values()`: the term
   * collection's iterator is a general-purpose one that calls a projection
   * closure per element, and three full sweeps per inference cycle — decay,
   * sampling, relevance propagation — turned that into two indirect calls for
   * every resident concept, every cycle. An index and a field read is the floor
   * for a sweep. The array is live, so a sweep may not add or remove concepts;
   * the sweeps in this class only ever mutate the concepts themselves.
   */
  residentEntries(concepts: TermMap<Concept>): TermMapEntry<Concept>[] {
    if (this.#residentEntriesCache === null) {
      this.#residentEntriesCache = concepts.getEntries();
    }
    return this.#residentEntriesCache;
  }

  topConcepts(concepts: TermMap<Concept>, n: number): Concept[] {
    // Over `values()` rather than `residentEntries()`: this is the default premise
    // source, called once per sampled concept per cycle, and the entry array is
    // only ever scanned — never indexed or kept. A sweep that walks the result
    // more than once still wants `residentEntries()`.
    return selectTopN(concepts.values(), n, (concept) => concept.priority);
  }

  /**
   * A random contiguous window of the priority-sorted store — the windowed-roulette
   * strategy's positional-local diversity.
   *
   * The window is taken from the whole sorted store rather than from `topConcepts`,
   * which returns *at most* `windowSize` concepts and so made the window the whole
   * result: the start offset was computed from an array that could not be longer
   * than the window, and the strategy's defining property never fired.
   */
  sampleWindow(concepts: TermMap<Concept>, windowSize: number, rng: RandomSource): Concept[] {
    if (windowSize <= 0) return [];
    const entries = this.residentEntries(concepts);
    const len = entries.length;
    if (len === 0) return [];
    if (len <= windowSize) return entries.map((e) => e.value);

    // Use cached priority-sorted array if available, otherwise build and cache it.
    let sorted = this.#sortedConceptsCache;
    if (this.#sortedConceptsDirty || sorted === null) {
      sorted = new Array(len);
      for (let i = 0; i < len; i++) {
        sorted[i] = entries[i]!.value;
      }
      sorted.sort((a, b) => b.priority - a.priority);
      this.#sortedConceptsCache = sorted;
      this.#sortedConceptsDirty = false;
    }

    const start = nextInt(rng, len - windowSize + 1);
    return sorted.slice(start, start + windowSize);
  }
}
