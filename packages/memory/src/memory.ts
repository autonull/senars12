import type { AttentionModel } from '@senars/strategies/types';
import type { Term, TermMapEntry, Truth } from '@senars/terms';
import { Stamp, TermMap } from '@senars/terms';
import type { Budget, Task } from '@senars/types';
import { NEUTRAL_BUDGET } from '@senars/types';
import { getOrInsert } from '@senars/util/collections';
import type { RandomSource } from '@senars/util/random';
import { GraphMemory } from './associative';
import type { AssociativeRegistry } from './associative';
import type { ConceptGraph } from './ConceptGraph';
import {
  Concept,
  type ConceptMergeResult,
  type ConceptTaskType,
  type TaskData,
} from './concept';
import { ConceptView } from './concept-view';
import { DEFAULT_MEMORY_CONFIG, type MemoryConfig, type ResolvedMemoryConfig } from './config';
import type { Focus } from './focus';
import { applyForgetting, updateAllFocus } from './memory-focus';
import type { MemoryHealth } from './health';
import type { Archive, Forgetting } from './lifecycle';
import type { EmbeddingLayer } from './links/EmbeddingLayer';
import type { LinkManager } from './links/LinkManager';
import type { MemoryIndex } from './memory-index';
import {
  type ClusterContext,
  createAbstractConcept as createAbstractConceptFrom,
  findDenseClusters as findDenseClustersIn,
} from './memory-clusters';
import { consolidateMemory, decayConcepts } from './memory-consolidation';
import {
  compactMemory,
  findOrphanedLinks,
  mergeConcepts as mergeConceptList,
  removeConceptsMatching,
} from './memory-maintenance';
import {
  computeMemoryHealth,
  computeStatistics,
  computeTotals,
  pressureBreakdown as computePressureBreakdown,
} from './memory-statistics';
import {
  collectBeliefs,
  collectGoals,
  collectQuestions,
  iterateBeliefs,
  iterateGoals,
  iterateQuestions,
} from './memory-tasks';
import {
  findConcepts as findConceptsIn,
  findSimilarConcepts as findSimilarConceptsIn,
  getRelatedConcepts as getRelatedConceptsIn,
} from './memory-queries';
import type { LinkPort, MemoryPorts, MemoryStatistics, StorePressure } from './ports/index';
import type { EvictionReport } from './pressure';
import { createMemoryComponents } from './memory-wiring';
import { RevisionLog, type RevisionEntry } from './revision-log';
import type { Belief, Question } from './view';

export type { RevisionEntry } from './revision-log';

export class Memory implements MemoryPorts {
  /** D17: bounded revision log capacity. */
  static readonly REVISION_LOG_CAP = 1000;
  #attentionModel: AttentionModel;
  private readonly concepts = new TermMap<Concept>();
  private readonly associative: AssociativeRegistry;
  private readonly config: ResolvedMemoryConfig;
  private readonly index: MemoryIndex;
  private readonly focus: Focus;
  private readonly archive: Archive;
  private readonly forgetting: Forgetting;
  private readonly linkManager: LinkManager;
  private readonly revisionLog = new RevisionLog(Memory.REVISION_LOG_CAP);
  private readonly view = new ConceptView();
  private cyclesSinceConsolidation = 0;
  private lastEviction: EvictionReport | undefined;

  constructor(
    config: MemoryConfig = DEFAULT_MEMORY_CONFIG,
    options?: { attentionModel?: AttentionModel }
  ) {
    const components = createMemoryComponents(config, options);
    this.config = components.config;
    this.#attentionModel = components.attentionModel;
    this.index = components.index;
    this.focus = components.focus;
    this.archive = components.archive;
    this.forgetting = components.forgetting;
    this.linkManager = components.linkManager;
    this.associative = components.associative;
  }

  getEmbeddingIndex(): EmbeddingLayer | undefined {
    return this.linkManager.getEmbeddingLayer();
  }

  getAssociativeMemories(): AssociativeRegistry {
    return this.associative;
  }

  /** Publish the co-activation graph as the `graph` associative memory. */
  attachConceptGraph(graph: ConceptGraph): ConceptGraph {
    this.associative.register(new GraphMemory(graph));
    return graph;
  }

  get size(): number {
    return this.concepts.size;
  }

  getConcept(term: Term): Concept | undefined {
    return this.concepts.get(term);
  }

  getLinkManager(): LinkManager {
    return this.linkManager;
  }

  /** The link surface as a port, for consumers that need recall and nothing else. */
  links(): LinkPort {
    return this.linkManager;
  }

  beliefs(concept: Concept): TaskData[] {
    return concept.getBeliefs();
  }

  taskCount(concept: Concept): number {
    return concept.totalTasks;
  }

  /** The `attention` slot's live instance; replacing it applies a reconfigure. */
  get attentionModel(): AttentionModel {
    return this.#attentionModel;
  }

  setAttentionModel(model: AttentionModel): void {
    this.#attentionModel = model;
  }

  listConcepts(): Concept[] {
    return Array.from(this.concepts.values());
  }

  *conceptValues(): IterableIterator<Concept> {
    for (const concept of this.concepts.values()) yield concept;
  }

  forEachConcept(fn: (concept: Concept) => void): void {
    const concepts = this.residentEntries();
    for (let i = 0; i < concepts.length; i++) fn(concepts[i]!.value);
  }

  private residentEntries(): TermMapEntry<Concept>[] {
    return this.view.residentEntries(this.concepts);
  }

  getFocusConcepts(): Concept[] {
    return this.focus.getFocusSet();
  }

  getFocus(): Focus {
    return this.focus;
  }

  getGoals(): Task[] {
    return collectGoals(this.concepts.values());
  }

  getBeliefs(): Belief[] {
    return collectBeliefs(this.concepts.values());
  }

  getQuestions(): Question[] {
    return collectQuestions(this.concepts.values());
  }

  /** Iterator over all beliefs without allocating an array. */
  beliefTasks(): IterableIterator<Belief> {
    return iterateBeliefs(this.concepts.values());
  }

  /** Iterator over all goals without allocating an array. */
  goalTasks(): IterableIterator<Task> {
    return iterateGoals(this.concepts.values());
  }

  /** Iterator over all questions without allocating an array. */
  questionTasks(): IterableIterator<Question> {
    return iterateQuestions(this.concepts.values());
  }

  stats(): MemoryStatistics {
    return this.getStatistics();
  }

  getConfig(): MemoryConfig {
    return this.config;
  }

  getMemoryPressure(): number {
    return this.capacityPressure();
  }

  getRelatedConcepts(term: Term, limit = 10): Concept[] {
    return getRelatedConceptsIn(this.concepts, this.linkManager, term, limit);
  }

  findConcepts(pattern: string, limit = 10): Concept[] {
    return findConceptsIn(this.concepts, pattern, limit);
  }

  addConcept(term: Term): Concept {
    return getOrInsert(this.concepts, term, () => {
      if (this.concepts.size >= this.config.maxConcepts) {
        applyForgetting(this.concepts, this.forgetting, (victim) => this.removeConcept(victim));
      }
      return this.adoptConcept(
        new Concept(term, {
          onRevision: (entry) => this.revisionLog.record(entry),
          bag: this.config.bag,
        })
      );
    });
  }

  /** Adopt an instance so restored concepts keep the identity links and revisions refer to. */
  private adoptConcept(concept: Concept): Concept {
    this.concepts.set(concept.term, concept);
    this.view.invalidate();
    if (this.config.enableIndexing) this.index.index(concept);
    this.getEmbeddingIndex()
      ?.indexConcept(concept.term)
      .catch(() => {
        // Fire-and-forget; embedding index failures are non-fatal
      });
    this.focus.addToFocus(concept);
    return concept;
  }

  addTask(
    term: Term,
    type: ConceptTaskType,
    truth?: Truth,
    budget: Budget = NEUTRAL_BUDGET,
    stamp?: Stamp
  ): boolean {
    const concept = this.addConcept(term);
    const createdStamp = stamp ?? Stamp.createInput();
    return concept.addTask(type, { term, truth, budget, stamp: createdStamp });
  }

  getRevisionHistory(term: Term): RevisionEntry[] {
    return this.revisionLog.forTerm(term);
  }

  removeConcept(term: Term): boolean {
    const concept = this.concepts.get(term);
    if (!concept) return false;
    this.focus.removeFromFocus(concept);
    if (this.config.enableIndexing) this.index.remove(concept);
    this.linkManager.removeAllLinksForTerm(term);
    this.concepts.delete(term);
    this.view.invalidate();
    return true;
  }

  /** The `n` highest-attention resident concepts, ranked without reading the clock. */
  topConcepts(n: number): Concept[] {
    return this.view.topConcepts(this.concepts, n);
  }

  /** A random contiguous window of the priority-sorted store. */
  sampleWindow(windowSize: number, rng: RandomSource): Concept[] {
    return this.view.sampleWindow(this.concepts, windowSize, rng);
  }

  consolidate(opts?: { cycleCount?: number }): void {
    consolidateMemory(
      {
        memory: this,
        config: this.config,
        attentionModel: this.attentionModel,
        cyclesSinceConsolidation: this.cyclesSinceConsolidation,
        setCycles: (cycles) => {
          this.cyclesSinceConsolidation = cycles;
        },
        decayAll: (cyclesElapsed) => this.decayAll(cyclesElapsed),
        recordEviction: (report) => {
          this.lastEviction = report;
        },
        applyLinkDecay: (rate) => this.linkManager.applyDecay(rate),
        updateAllFocus: () => updateAllFocus(this.focus, this.concepts, this.config.focusMaxConcepts),
      },
      opts
    );
  }

  private clusterContext(): ClusterContext {
    return {
      forEachConcept: (fn) => this.forEachConcept(fn),
      getConcept: (term) => this.getConcept(term),
      getLinks: (term) => this.linkManager.getLinks(term),
      addConcept: (term) => this.addConcept(term),
      addLink: (source, target, priority) => {
        this.linkManager.addLink(source, target, { type: 'term-link', priority });
      },
    };
  }

  findDenseClusters(
    minSize = 3,
    minLinkStrength = 0.5
  ): Array<{ concepts: Concept[]; hasAbstract: boolean }> {
    return findDenseClustersIn(this.clusterContext(), minSize, minLinkStrength);
  }

  createAbstractConcept(name: string, sourceConcepts: Concept[]): Concept {
    return createAbstractConceptFrom(this.clusterContext(), name, sourceConcepts);
  }

  removeConceptsMatching(pattern: string): number {
    return removeConceptsMatching(
      { listConcepts: () => this.listConcepts(), removeConcept: (term) => this.removeConcept(term) },
      pattern
    );
  }

  /** Archive out of the live store so eviction actually relieves pressure. */
  archiveConcept(concept: Concept): boolean {
    if (!this.config.enableArchive) return false;
    this.archive.archive(concept);
    return this.removeConcept(concept.term);
  }

  clear(): void {
    this.concepts.clear();
    this.revisionLog.clear();
    this.focus.clearFocus();
    if (this.config.enableIndexing) this.index.clear();
    if (this.config.enableArchive) this.archive.clear();
    this.linkManager.applyDecay(1);
    this.view.invalidate();
  }

  /** Pressure in `0..1`, derived once by `storePressure`. */
  capacityPressure(): number {
    return this.pressureBreakdown().capacity;
  }

  /** The two bounds behind {@link capacityPressure}, so a report names both. */
  pressureBreakdown(): StorePressure {
    return computePressureBreakdown(this.concepts.values(), this.config);
  }

  /** Totals without the tercile pass; what persistence serializes. */
  totals(): { totalConcepts: number; totalTasks: number } {
    return computeTotals(this.concepts.values());
  }

  getStatistics(): MemoryStatistics {
    return computeStatistics({
      concepts: this.concepts.values(),
      config: this.config,
      focusSize: this.focus.size,
      archiveSize: () => this.archive.size,
      indexStats: () => this.index.stats,
      archiveStats: () => this.archive.stats,
    });
  }

  setConfig(updates: Partial<MemoryConfig>): void {
    Object.assign(this.config, updates);
  }

  retrieveFromArchive(term: Term): Concept | undefined {
    if (!this.config.enableArchive) return undefined;
    const concept = this.archive.unarchive(term);
    return concept ? this.adoptConcept(concept) : undefined;
  }

  queryBySymbol(symbol: string): Concept[] {
    return this.config.enableIndexing ? this.index.getByAtomic(symbol) : [];
  }

  queryByTimeRange(start: number, end: number): Concept[] {
    return this.config.enableIndexing ? this.index.getByTemporal([start, end]) : [];
  }

  checkHealth(): MemoryHealth {
    return computeMemoryHealth(
      this.capacityPressure(),
      this.cyclesSinceConsolidation,
      this.config.consolidationInterval
    );
  }

  compact(): void {
    compactMemory({
      size: this.size,
      listConcepts: () => this.listConcepts(),
      removeConcept: (term) => this.removeConcept(term),
      updateAllFocus: () => updateAllFocus(this.focus, this.concepts, this.config.focusMaxConcepts),
      findOrphanedLinks: () => this.findOrphanedLinks(),
    });
  }

  mergeConcepts(concepts: Concept[]): ConceptMergeResult | null {
    return mergeConceptList(concepts);
  }

  findSimilarConcepts(term: Term, limit = 10): Concept[] {
    return findSimilarConceptsIn(this.concepts, term, limit);
  }

  private decayAll(cyclesElapsed: number): void {
    decayConcepts(
      this.residentEntries(),
      this.attentionModel,
      cyclesElapsed,
      this.config.activationDecayRate,
      () => this.view.invalidate()
    );
  }

  evictionReport(): EvictionReport | undefined {
    return this.lastEviction;
  }

  private findOrphanedLinks(): Concept[] {
    return findOrphanedLinks(
      this.concepts.values(),
      (term) => this.linkManager.getLinks(term),
      (term) => this.concepts.has(term)
    );
  }
}

export {
  deserialize,
  repair,
  type SerializedMemory,
  serialize,
  validate,
} from './state/serialization';
