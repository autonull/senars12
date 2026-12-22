/**
 * Fold Memory — pure projections over the episodic log.
 *
 * The episodic log is the single source of truth; this class provides
 * the same public API but as read-only projections with mutations
 * becoming log appends (fire-and-forget).
 *
 * Projections:
 * - semantic: resident concepts derived from belief_added/revision episodes
 * - procedural: task bags derived from task admission episodes
 * - episodic: log replay and link/revision/archive projections
 */

import type { AttentionModel } from '@senars/strategies/types';
import type { Stamp, Term, Truth } from '@senars/terms';
import type { Budget, Task } from '@senars/types';
import { DEFAULT_MEMORY_CONFIG, type MemoryConfig, type ResolvedMemoryConfig } from '../config';
import type { EpisodicMemory } from '../EpisodicMemory';
import type { EmbeddingGenerator } from '../embedding';
import { Focus } from '../focus';
import type { MemoryHealth } from '../health';
import type { Layer } from '../links/Layer';
import type { LinkEntry, LinkType } from '../links/types';
import type { LinkManager } from '../links/LinkManager';
import { type Concept, type ConceptTaskType, type TaskData } from '../concept';
import type { ConceptGraph } from '../ConceptGraph';
import type { LinkPort, MemoryPorts, MemoryStatistics, StorePressure } from '../ports/index';
import type { EvictionReport } from '../pressure';
import type { RandomSource } from '@senars/util/random';
import type { AssociativeRegistry, Belief, MemoryStats, Question } from '../view';
import type { SemanticSimilarity } from '../view';
import {
  buildProjectionsFromLog,
  logConceptAdded,
  logConceptArchived,
  logConceptRemoved,
  logConsolidation,
  logEviction,
  logTaskAdmitted,
  rebuildFocus,
} from './episodic';
import { FoldLinks } from './links';
import { ProceduralFold } from './procedural';
import { SemanticFold } from './semantic';
import { FoldStats } from './stats';

/** Fold Memory — pure projections over the episodic log. */
export class FoldMemory implements MemoryPorts {
  /** D17: bounded revision log capacity. */
  static readonly REVISION_LOG_CAP = 1000;

  readonly #log: EpisodicMemory;
  readonly #config: ResolvedMemoryConfig & { embeddingGenerator?: EmbeddingGenerator };
  readonly #clock: () => number;

  #semantic: SemanticFold | undefined;
  #procedural: ProceduralFold | undefined;
  #links: FoldLinks | undefined;
  #stats: FoldStats | undefined;
  #revisions: Array<{ termKey: string }> = [];
  #archiveLog: unknown[] = [];
  #lastProjectionTs = 0;
  #projectionsBuilt = false;
  #cyclesSinceConsolidation = 0;

  /** Pending log appends (fire-and-forget). */
  #pendingAppends: Array<() => Promise<void>> = [];

  constructor(
    log: EpisodicMemory,
    config: MemoryConfig = DEFAULT_MEMORY_CONFIG,
    options?: {
      attentionModel?: AttentionModel;
      clock?: () => number;
    }
  ) {
    this.#log = log;
    this.#config = { ...DEFAULT_MEMORY_CONFIG, ...config } as ResolvedMemoryConfig & {
      embeddingGenerator?: EmbeddingGenerator;
    };
    this.#clock = options?.clock ?? (() => Date.now());

    // Build initial projections from log (async, non-blocking)
    this.#buildProjectionsFromLog().catch(() => {
      // Ignore errors during initial build
    });
  }

  /** Build projections from the log. */
  async #buildProjectionsFromLog(): Promise<void> {
    const episodes = await this.#log.getEpisodes({ limit: 10000 });
    const { concepts, tasks, links, revisions, archiveLog } = buildProjectionsFromLog(
      episodes,
      this.#config
    );

    this.#semantic = new SemanticFold(concepts, this.#config, { clock: this.#clock });
    this.#procedural = new ProceduralFold(tasks, concepts, this.#clock);
    this.#links = new FoldLinks(
      () => this.#semantic,
      this.#log,
      (append) => this.#queueAppend(append)
    );
    this.#stats = new FoldStats(
      () => this.#semantic,
      () => this.#procedural,
      () => this.#revisions,
      this.#config,
      this.#log,
      (append) => this.#queueAppend(append),
      (term) => this.removeConcept(term)
    );
    this.#revisions = revisions;
    this.#archiveLog = archiveLog;
    this.#projectionsBuilt = true;
    this.#lastProjectionTs = this.#clock();
  }

  /** Ensure projections are built (called by read methods). */
  #ensureProjections(): void {
    if (!this.#projectionsBuilt) {
      this.#buildProjectionsFromLog().catch(() => {});
    }
  }

  /** Queue a log append (fire-and-forget). */
  #queueAppend(appendFn: () => Promise<void>): void {
    this.#pendingAppends.push(appendFn);
    this.#processPendingAppends();
  }

  /** Process pending log appends. */
  async #processPendingAppends(): Promise<void> {
    while (this.#pendingAppends.length > 0) {
      const append = this.#pendingAppends.shift()!;
      try {
        await append();
      } catch {
        // Ignore log append errors
      }
    }
  }

  // ============================================================================
  // MemoryPorts implementation - delegate to semantic/procedural folds
  // ============================================================================

  get attentionModel(): AttentionModel {
    const focus = this.#semantic?.getFocus();
    if (!focus) {
      // Return a minimal AttentionModel implementation
      return {
        prime: () => 0,
        decay: () => 0,
        tick: () => {},
        metadata: { name: 'fallback', description: 'Fallback attention model' },
      };
    }
    // This is a hack - need proper attention model
    return focus as unknown as AttentionModel;
  }

  setAttentionModel(model: AttentionModel): void {
    // Would need to store attention model
  }

  /** Current number of resident (non-archived) concepts. */
  get size(): number {
    this.#ensureProjections();
    if (!this.#semantic) return 0;
    return this.#semantic.size;
  }

  // --- ConceptReader ---

  listConcepts(): Concept[] {
    this.#ensureProjections();
    if (!this.#semantic) return [];
    return this.#semantic.listConcepts();
  }

  *conceptValues(): IterableIterator<Concept> {
    this.#ensureProjections();
    if (!this.#semantic) return;
    yield* this.#semantic.conceptValues();
  }

  getConcept(term: Term): Concept | undefined {
    this.#ensureProjections();
    if (!this.#semantic) return undefined;
    return this.#semantic.getConcept(term);
  }

  // --- ConceptWriter ---

  addConcept(term: Term): Concept {
    this.#ensureProjections();
    if (!this.#semantic) throw new Error('Semantic fold not initialized');
    const concept = this.#semantic.addConcept(term);
    this.#queueAppend(logConceptAdded(this.#log, term));
    return concept;
  }

  removeConcept(term: Term): boolean {
    this.#ensureProjections();
    if (!this.#semantic) return false;
    const existed = this.#semantic.removeConcept(term);
    if (existed) {
      this.#queueAppend(logConceptRemoved(this.#log, term));
    }
    return existed;
  }

  archiveConcept(concept: Concept): boolean {
    this.#ensureProjections();
    if (!this.#semantic) return false;
    const result = this.#semantic.archiveConcept(concept);
    if (result) {
      this.#queueAppend(logConceptArchived(this.#log, concept.term));
    }
    return result;
  }

  clear(): void {
    this.#ensureProjections();
    if (!this.#semantic) return;
    this.#semantic.clear();
    this.#procedural = new ProceduralFold(new Map(), new Map(), this.#clock);
    this.#revisions = [];
    this.#archiveLog = [];
  }

  // --- TaskAdmission ---

  addTask(term: Term, type: ConceptTaskType, truth?: Truth, budget?: Budget, stamp?: Stamp): boolean {
    this.#ensureProjections();
    if (!this.#semantic || !this.#procedural) return false;
    const concept = this.#semantic.addConcept(term);
    const result = this.#procedural.addTask(term, type, truth, budget, stamp);
    if (result) {
      this.#queueAppend(logTaskAdmitted(this.#log, term, type, truth, budget, stamp));
    }
    return result;
  }

  // --- BeliefTable ---

  beliefs(concept: Concept): TaskData[] {
    if (!this.#procedural) return [];
    return this.#procedural.beliefs(concept);
  }

  taskCount(concept: Concept): number {
    if (!this.#procedural) return 0;
    return this.#procedural.taskCount(concept);
  }

  // --- GoalEnumeration ---

  getGoals(): Task[] {
    this.#ensureProjections();
    if (!this.#procedural) return [];
    return this.#procedural.getGoals();
  }

  // --- Belief/Question Enumeration (FoldStats) ---

  getBeliefs(): Belief[] {
    return this.#requireStats().getBeliefs();
  }

  getQuestions(): Question[] {
    return this.#requireStats().getQuestions();
  }

  // --- StatisticsView (FoldStats) ---

  stats(): MemoryStats {
    return this.#requireStats().stats();
  }

  capacityPressure(): number {
    return this.#requireStats().capacityPressure();
  }

  pressureBreakdown(): StorePressure {
    return this.#requireStats().pressureBreakdown();
  }

  totals(): { totalConcepts: number; totalTasks: number } {
    return this.#requireStats().totals();
  }

  getStatistics(): MemoryStatistics {
    return this.#requireStats().getStatistics();
  }

  checkHealth(): MemoryHealth {
    return this.#requireStats().checkHealth();
  }

  getMemoryPressure(): number {
    return this.#requireStats().getMemoryPressure();
  }

  evictionReport(): EvictionReport | undefined {
    return this.#requireStats().evictionReport();
  }

  // --- SymbolIndex (FoldStats) ---

  queryBySymbol(symbol: string): Concept[] {
    return this.#requireStats().queryBySymbol(symbol);
  }

  queryByTimeRange(start: number, end: number): Concept[] {
    return this.#requireStats().queryByTimeRange(start, end);
  }

  findConcepts(pattern: string, limit = 10): Concept[] {
    return this.#requireStats().findConcepts(pattern, limit);
  }

  findSimilarConcepts(term: Term, limit = 10): Concept[] {
    return this.#requireStats().findSimilarConcepts(term, limit);
  }

  getRelatedConcepts(term: Term, limit = 10): Concept[] {
    return this.#requireStats().getRelatedConcepts(term, limit);
  }

  // --- LinkPort (FoldLinks) ---

  links(): LinkPort {
    return this.#requireLinks().links();
  }

  attachConceptGraph(graph: ConceptGraph): ConceptGraph {
    return this.#requireLinks().attachConceptGraph(graph);
  }

  getLinks(
    sourceTerm: Term,
    options?: { layer?: string; type?: LinkType; minPriority?: number; maxResults?: number }
  ): LinkEntry[] {
    return this.#requireLinks().getLinks(sourceTerm, options);
  }

  getLinkPriority(sourceTerm: Term, targetTerm: Term, layerName = 'term'): number {
    return this.#requireLinks().getLinkPriority(sourceTerm, targetTerm, layerName);
  }

  addLink(
    sourceTerm: Term,
    targetTerm: Term,
    options?: { layer?: string; type?: LinkType; priority?: number }
  ): LinkEntry | null {
    return this.#requireLinks().addLink(sourceTerm, targetTerm, options);
  }

  removeByTerm(sourceTerm: Term, targetTerm: Term, type?: LinkType): boolean {
    return this.#requireLinks().removeByTerm(sourceTerm, targetTerm, type);
  }

  removeAllLinksForTerm(term: Term): void {
    this.#requireLinks().removeAllLinksForTerm(term);
  }

  getLayer(name: string): Layer | undefined {
    return this.#requireLinks().getLayer(name);
  }

  setLayer(name: string, layer: Layer): void {
    this.#requireLinks().setLayer(name, layer);
  }

  applyDecay(decayRate?: number): void {
    this.#requireLinks().applyDecay(decayRate);
  }

  // --- MemoryClock ---

  consolidate(opts?: { cycleCount?: number }): void {
    const cycles = opts?.cycleCount ?? 1;
    this.#cyclesSinceConsolidation += cycles;

    if (this.#cyclesSinceConsolidation >= this.#config.consolidationInterval) {
      this.#cyclesSinceConsolidation = 0;

      if (!this.#semantic) return;
      this.#semantic.getLinkManager().applyDecay();
      this.#stats?.applyForgetting();
      this.#semantic.getFocus().clearFocus();
      rebuildFocus(
        this.#semantic.getFocus(),
        this.#semantic.concepts,
        this.#config.focusMaxConcepts
      );

      this.#queueAppend(logConsolidation(this.#log, cycles));
    }
  }

  // --- MemoryView methods (FoldStats) ---

  topConcepts(limit: number): Concept[] {
    return this.#requireStats().topConcepts(limit);
  }

  sampleWindow(windowSize: number, rng: RandomSource): Concept[] {
    return this.#requireStats().sampleWindow(windowSize, rng);
  }

  // --- Additional Memory methods (FoldStats) ---

  getEmbeddingIndex(): SemanticSimilarity | undefined {
    return this.#requireStats().getEmbeddingIndex();
  }

  getAssociativeMemories(): AssociativeRegistry {
    return this.#requireStats().getAssociativeMemories();
  }

  getLinkManager(): LinkManager {
    return this.#requireStats().getLinkManager();
  }

  getFocusConcepts(): Concept[] {
    return this.#requireStats().getFocusConcepts();
  }

  getFocus(): Focus {
    this.#ensureProjections();
    if (!this.#semantic) return new Focus();
    return this.#semantic.getFocus();
  }

  getConfig(): ResolvedMemoryConfig {
    return this.#requireStats().getConfig();
  }

  getRevisionHistory(term: Term): Array<{ termKey: string }> {
    this.#ensureProjections();
    return this.#requireStats().getRevisionHistory(term);
  }

  findDenseClusters(minStrength: number, maxClusters: number): Concept[][] {
    return this.#requireStats().findDenseClusters(minStrength, maxClusters);
  }

  removeConceptsMatching(pattern: string): number {
    return this.#requireStats().removeConceptsMatching(pattern);
  }

  compact(): void {
    this.#requireStats().applyForgetting();
  }

  // --- Private helpers ---

  #requireLinks(): FoldLinks {
    this.#ensureProjections();
    if (!this.#links) throw new Error('Fold links not initialized');
    return this.#links;
  }

  #requireStats(): FoldStats {
    this.#ensureProjections();
    if (!this.#stats) throw new Error('Fold stats not initialized');
    return this.#stats;
  }
}

/** Create a FoldMemory instance. */
export function createFoldMemory(
  log: EpisodicMemory,
  config?: MemoryConfig,
  options?: { attentionModel?: AttentionModel; clock?: () => number }
): FoldMemory {
  return new FoldMemory(log, config, options);
}
