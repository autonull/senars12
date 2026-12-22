/**
 * Fold Statistics — statistics, health and view projections over the semantic fold.
 */

import type { Term } from '@senars/terms';
import { termKey } from '@senars/terms';
import type { RandomSource } from '@senars/util/random';
import { Focus } from '../focus';
import type { MemoryHealth } from '../health';
import type { LinkManager } from '../links/LinkManager';
import type { MemoryStatistics, StorePressure } from '../ports/index';
import type { EvictionReport } from '../pressure';
import type { Concept } from '../concept';
import type { AssociativeRegistry, Belief, MemoryStats, Question, SemanticSimilarity } from '../view';
import type { ProceduralFold } from './procedural';
import type { SemanticFold } from './semantic';
import type { ResolvedMemoryConfig } from '../config';
import type { EpisodicMemory } from '../EpisodicMemory';
import { logEviction } from './episodic';
import type { AppendQueue, SemanticRef } from './links';

const EMPTY_STATISTICS: MemoryStatistics = {
  totalConcepts: 0,
  totalTasks: 0,
  focusedConcepts: 0,
  archivedConcepts: 0,
  memoryPressure: 0,
  utilization: 0,
  pressureByBound: { concepts: 0, tasks: 0 },
  conceptDistribution: { lowPriority: 0, mediumPriority: 0, highPriority: 0 },
};

const HEALTHY: MemoryHealth = {
  isHealthy: true,
  pressureLevel: 0,
  consolidationNeeded: false,
  forgettingNeeded: false,
  recommendations: [],
};

/** Statistics and view projections over the semantic/procedural folds. */
export class FoldStats {
  readonly #semantic: SemanticRef;
  readonly #proceduralRef: () => ProceduralFold | undefined;
  readonly #revisionsRef: () => Array<{ termKey: string }>;
  readonly #config: ResolvedMemoryConfig;
  readonly #log: EpisodicMemory;
  readonly #enqueue: AppendQueue;
  readonly #removeConcept: (term: Term) => boolean;

  constructor(
    semantic: SemanticRef,
    proceduralRef: () => ProceduralFold | undefined,
    revisionsRef: () => Array<{ termKey: string }>,
    config: ResolvedMemoryConfig,
    log: EpisodicMemory,
    enqueue: AppendQueue,
    removeConcept: (term: Term) => boolean
  ) {    this.#semantic = semantic;
    this.#proceduralRef = proceduralRef;
    this.#revisionsRef = revisionsRef;
    this.#config = config;
    this.#log = log;
    this.#enqueue = enqueue;
    this.#removeConcept = removeConcept;
  }

  stats(): MemoryStats {
    return this.getStatistics();
  }

  capacityPressure(): number {
    const semantic = this.#semantic();
    if (!semantic) return 0;
    return semantic.capacityPressure();
  }

  pressureBreakdown(): StorePressure {
    const semantic = this.#semantic();
    if (!semantic) return { concepts: 0, tasks: 0, capacity: 0 };
    return semantic.pressureBreakdown();
  }

  totals(): { totalConcepts: number; totalTasks: number } {
    const semantic = this.#semantic();
    if (!semantic) return { totalConcepts: 0, totalTasks: 0 };
    return semantic.totals();
  }

  getStatistics(): MemoryStatistics {
    const semantic = this.#semantic();
    if (!semantic) return EMPTY_STATISTICS;
    return semantic.getStatistics();
  }

  checkHealth(): MemoryHealth {
    const semantic = this.#semantic();
    if (!semantic) return HEALTHY;
    return semantic.checkHealth();
  }

  getMemoryPressure(): number {
    return this.capacityPressure();
  }

  evictionReport(): EvictionReport | undefined {
    return undefined;
  }

  // --- Enumeration (procedural fold) ---

  getBeliefs(): Belief[] {
    const procedural = this.#proceduralRef();
    if (!procedural) return [];
    return procedural.getBeliefs();
  }

  getQuestions(): Question[] {
    const procedural = this.#proceduralRef();
    if (!procedural) return [];
    return procedural.getQuestions();
  }

  // --- Symbol index queries ---

  queryBySymbol(symbol: string): Concept[] {
    const semantic = this.#semantic();
    if (!semantic) return [];
    return semantic.queryBySymbol(symbol);
  }

  queryByTimeRange(start: number, end: number): Concept[] {
    const semantic = this.#semantic();
    if (!semantic) return [];
    return semantic.queryByTimeRange(start, end);
  }

  findConcepts(pattern: string, limit = 10): Concept[] {
    const semantic = this.#semantic();
    if (!semantic) return [];
    return semantic.findConcepts(pattern, limit);
  }

  findSimilarConcepts(term: Term, limit = 10): Concept[] {
    const semantic = this.#semantic();
    if (!semantic) return [];
    return semantic.findSimilarConcepts(term, limit);
  }

  getRelatedConcepts(term: Term, limit = 10): Concept[] {
    const semantic = this.#semantic();
    if (!semantic) return [];
    return semantic.getRelatedConcepts(term, limit);
  }

  // --- Memory view ---

  topConcepts(limit: number): Concept[] {
    const semantic = this.#semantic();
    if (!semantic) return [];
    return semantic.topConcepts(limit);
  }

  sampleWindow(windowSize: number, rng: RandomSource): Concept[] {
    const semantic = this.#semantic();
    if (!semantic) return [];
    return semantic.sampleWindow(windowSize, rng);
  }

  getEmbeddingIndex(): SemanticSimilarity | undefined {
    const semantic = this.#semantic();
    if (!semantic) return undefined;
    return semantic.getEmbeddingIndex();
  }

  getAssociativeMemories(): AssociativeRegistry {
    const semantic = this.#semantic();
    if (!semantic) return null as unknown as AssociativeRegistry;
    return semantic.getAssociativeMemories() as AssociativeRegistry;
  }

  getLinkManager(): LinkManager {
    const semantic = this.#semantic();
    if (!semantic) throw new Error('Semantic fold not initialized');
    return semantic.getLinkManager();
  }

  getFocusConcepts(): Concept[] {
    const semantic = this.#semantic();
    if (!semantic) return [];
    return semantic.getFocusConcepts();
  }

  getFocus(): Focus {
    const semantic = this.#semantic();
    if (!semantic) return new Focus();
    return semantic.getFocus();
  }

  getConfig(): ResolvedMemoryConfig {
    return this.#config;
  }

  getRevisionHistory(term: Term): Array<{ termKey: string }> {
    const key = termKey(term);
    return this.#revisionsRef().filter((r) => r.termKey === key);
  }

  findDenseClusters(minStrength: number, maxClusters: number): Concept[][] {
    const semantic = this.#semantic();
    if (!semantic) return [];
    return semantic.findDenseClusters(minStrength, maxClusters);
  }

  removeConceptsMatching(pattern: string): number {
    const semantic = this.#semantic();
    if (!semantic) return 0;
    return semantic.removeConceptsMatching(pattern);
  }

  /** Forgetting pass: evict one victim concept if the link manager elects one. */
  applyForgetting(): void {
    const semantic = this.#semantic();
    if (!semantic) return;
    const victim = (semantic.getLinkManager() as unknown as {
      selectVictim?: (concepts: Concept[]) => Concept | undefined;
    }).selectVictim?.(semantic.listConcepts());
    if (victim) {
      this.#removeConcept(victim.term);
      this.#enqueue(logEviction(this.#log, 'forgetting'));
    }
  }
}
