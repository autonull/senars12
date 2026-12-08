/**
 * Fold-Derived Memory Views — materialized views of memory indexes derived from the event log.
 *
 * These replace the private stores of CausalIndex, ConceptGraph, Associative/EmbeddingLayer,
 * and EpisodeConsolidator with fold views that preserve every query surface.
 * Forgetting/archive → view eviction.
 */

import type { Episode } from '@senars/types/episodic-memory';
import type { Term } from '@senars/terms/index';
import { atom, fromNarsese, getArgs, termKey } from '@senars/terms/index';
import { generateId } from '@senars/util/id';
import { cosineNormalized, normalize } from '@senars/util/similarity';
import { softFalloff } from '@senars/util/numeric';
import type { RecallHit } from './associative';
import type { CoActivationEdge } from './ConceptGraph';
import type { ConsolidationResult, EpisodeCandidate } from './episode-consolidator';
import type { IndexedEmbedding } from './links/EmbeddingLayer';

/** Parse context strings to Terms, skipping invalid ones. */
function parseContext(context: string[]): Term[] {
  const terms: Term[] = [];
  for (const s of context) {
    const term = fromNarsese(s);
    if (term) terms.push(term);
  }
  return terms;
}

/** Base fold view interface. */
export interface FoldView<T> {
  /** View name. */
  name: string;
  /** Current version. */
  version: number;
  /** Last updated timestamp. */
  lastUpdated: number;
  /** Whether view is stale (needs refresh). */
  stale: boolean;
  /** Refresh the view from the log. */
  refresh(): Promise<void>;
  /** Evict the view (forgetting). */
  evict(): void;
  /** Get the view data. */
  getData(): T;
}

/** Causal index fold view. */
export interface CausalIndexView extends FoldView<CausalIndexData> {
  causedBy(id: string): Episode[];
  leadingTo(id: string): Episode[];
}

export interface CausalIndexData {
  byCauses: Map<string, Episode[]>;
  byConsequences: Map<string, Episode[]>;
}

/** Create a causal index fold view. */
export function createCausalIndexView(getLog: () => Episode[]): CausalIndexView {
  const data: CausalIndexData = { byCauses: new Map(), byConsequences: new Map() };
  let version = 0;
  let lastUpdated = 0;
  let stale = true;

  const rebuild = (): void => {
    const log = getLog();
    data.byCauses.clear();
    data.byConsequences.clear();

    for (const episode of log) {
      for (const cause of episode.causes ?? []) {
        const arr = data.byCauses.get(cause) ?? [];
        arr.push(episode);
        data.byCauses.set(cause, arr);
      }
      for (const consequence of episode.consequences ?? []) {
        const arr = data.byConsequences.get(consequence) ?? [];
        arr.push(episode);
        data.byConsequences.set(consequence, arr);
      }
    }
    version++;
    lastUpdated = Date.now();
    stale = false;
  };

  return {
    name: 'CausalIndex',
    get version() {
      return version;
    },
    get lastUpdated() {
      return lastUpdated;
    },
    get stale() {
      return stale;
    },
    async refresh() {
      rebuild();
    },
    evict() {
      data.byCauses.clear();
      data.byConsequences.clear();
      stale = true;
    },
    getData() {
      return data;
    },
    causedBy(id: string) {
      return data.byCauses.get(id) ?? [];
    },
    leadingTo(id: string) {
      return data.byConsequences.get(id) ?? [];
    },
  };
}

/** Concept graph fold view. */
export interface ConceptGraphView extends FoldView<ConceptGraphData> {
  neighbors(term: Term, depth?: number): CoActivationEdge[];
  subgraph(terms: Term[]): CoActivationEdge[];
}

export interface ConceptGraphData {
  edges: CoActivationEdge[];
  adjacency: Map<string, CoActivationEdge[]>;
}

const EDGE_KEY = (source: string, target: string): string => `${source}->${target}`;

/** Create a concept graph fold view. */
export function createConceptGraphView(getLog: () => Episode[]): ConceptGraphView {
  const data: ConceptGraphData = { edges: [], adjacency: new Map() };
  let version = 0;
  let lastUpdated = 0;
  let stale = true;

  const rebuild = (): void => {
    const log = getLog();
    data.edges = [];
    data.adjacency.clear();

    for (const episode of log) {
      const terms = episode.context?.map((t) => t.toString()) ?? [];
      for (let i = 0; i < terms.length - 1; i++) {
        const source = terms[i]!;
        const target = terms[i + 1]!;
        const key = EDGE_KEY(source, target);
        let edge = data.edges.find((e) => e.targetTerm.toString() === target && e.targetTerm.toString() === target);
        if (!edge) {
          edge = { targetTerm: atom(target), weight: 0, evidenceCount: 0, lastUpdated: Date.now() };
          data.edges.push(edge);
        }
        edge.evidenceCount++;
        edge.weight = Math.log(1 + edge.evidenceCount);
      }
    }
    data.adjacency.clear();
    for (const edge of data.edges) {
      const arr = data.adjacency.get(edge.targetTerm.toString()) ?? [];
      arr.push(edge);
      data.adjacency.set(edge.targetTerm.toString(), arr);
    }
    version++;
    lastUpdated = Date.now();
    stale = false;
  };

  return {
    name: 'ConceptGraph',
    get version() {
      return version;
    },
    get lastUpdated() {
      return lastUpdated;
    },
    get stale() {
      return stale;
    },
    async refresh() {
      rebuild();
    },
    evict() {
      data.edges = [];
      data.adjacency.clear();
      stale = true;
    },
    getData() {
      return data;
    },
    neighbors(term: Term, depth = 1): CoActivationEdge[] {
      const key = term.toString();
      const visited = new Set<string>();
      const result: CoActivationEdge[] = [];
      const queue: { key: string; depth: number }[] = [{ key, depth }];

      while (queue.length > 0) {
        const { key: currentKey, depth: currentDepth } = queue.shift()!;
        if (visited.has(currentKey) || currentDepth > depth) continue;
        visited.add(currentKey);
        const edges = data.adjacency.get(currentKey) ?? [];
        for (const edge of edges) {
          result.push(edge);
          if (currentDepth < depth) queue.push({ key: edge.targetTerm.toString(), depth: currentDepth + 1 });
        }
      }
      return result;
    },
    subgraph(terms: Term[]): CoActivationEdge[] {
      const termKeys = new Set(terms.map((t) => t.toString()));
      return data.edges.filter((e) => termKeys.has(e.targetTerm.toString()));
    },
  };
}

/** Associative memory fold view. */
export interface AssociativeMemoryView extends FoldView<AssociativeMemoryData> {
  recall(cue: Term, limit?: number): RecallHit[];
}

export interface AssociativeMemoryData {
  index: Map<string, RecallHit[]>;
}

/** Create an associative memory fold view. */
export function createAssociativeMemoryView(getLog: () => Episode[]): AssociativeMemoryView {
  const data: AssociativeMemoryData = { index: new Map() };
  let version = 0;
  let lastUpdated = 0;
  let stale = true;

  const rebuild = (): void => {
    const log = getLog();
    data.index.clear();

    for (const episode of log) {
      const terms = episode.context?.map((t) => t.toString()) ?? [];
      for (const term of terms) {
        const hits = data.index.get(term) ?? [];
        hits.push({ term: atom(term), strength: 1.0 });
        data.index.set(term, hits);
      }
    }
    version++;
    lastUpdated = Date.now();
    stale = false;
  };

  return {
    name: 'AssociativeMemory',
    get version() {
      return version;
    },
    get lastUpdated() {
      return lastUpdated;
    },
    get stale() {
      return stale;
    },
    async refresh() {
      rebuild();
    },
    evict() {
      data.index.clear();
      stale = true;
    },
    getData() {
      return data;
    },
    recall(cue: Term, limit = 10): RecallHit[] {
      const termKey = cue.toString();
      return (data.index.get(termKey) ?? []).slice(0, limit);
    },
  };
}

/** Embedding layer fold view. */
export interface EmbeddingLayerView extends FoldView<EmbeddingLayerData> {
  similar(term: Term, limit?: number): { term: Term; similarity: number }[];
  addEmbedding(term: Term, vector: number[]): void;
}

export interface EmbeddingLayerData {
  embeddings: Map<string, IndexedEmbedding>;
  generator: any;
}

/** Create an embedding layer fold view. */
export function createEmbeddingLayerView(
  getLog: () => Episode[],
  embeddingGenerator: any
): EmbeddingLayerView {
  const data: EmbeddingLayerData = { embeddings: new Map(), generator: embeddingGenerator };
  let version = 0;
  let lastUpdated = 0;
  let stale = true;

  const rebuild = (): void => {
    const log = getLog();
    data.embeddings.clear();

    for (const episode of log) {
      const terms = episode.context?.map((t) => t.toString()) ?? [];
      for (const term of terms) {
        if (!data.embeddings.has(term)) {
          data.embeddings.set(term, {
            term: atom(term),
            embedding: embeddingGenerator(term),
          });
        }
      }
    }
    version++;
    lastUpdated = Date.now();
    stale = false;
  };

  return {
    name: 'EmbeddingLayer',
    get version() {
      return version;
    },
    get lastUpdated() {
      return lastUpdated;
    },
    get stale() {
      return stale;
    },
    async refresh() {
      rebuild();
    },
    evict() {
      data.embeddings.clear();
      stale = true;
    },
    getData() {
      return data;
    },
    similar(term: Term, limit = 10): { term: Term; similarity: number }[] {
      const queryVec = embeddingGenerator(term.toString());
      const scored: { term: Term; similarity: number }[] = [];
      for (const [, embedding] of data.embeddings) {
        const sim = cosineNormalized(queryVec, embedding.embedding);
        if (sim > 0) scored.push({ term: embedding.term, similarity: sim });
      }
      scored.sort((a, b) => b.similarity - a.similarity);
      return scored.slice(0, limit);
    },
    addEmbedding(term: Term, vector: number[]) {
      data.embeddings.set(term.toString(), { term, embedding: vector });
    },
  };
}

/** Episode consolidator fold view. */
export interface EpisodeConsolidatorView extends FoldView<EpisodeConsolidatorData> {
  candidates(): EpisodeCandidate[];
  consolidate(candidate: EpisodeCandidate): ConsolidationResult;
}

export interface EpisodeConsolidatorData {
  candidates: EpisodeCandidate[];
}

/** Create an episode consolidator fold view. */
export function createEpisodeConsolidatorView(getLog: () => Episode[]): EpisodeConsolidatorView {
  const data: EpisodeConsolidatorData = { candidates: [] };
  let version = 0;
  let lastUpdated = 0;
  let stale = true;

  const rebuild = (): void => {
    const log = getLog();
    data.candidates = [];

    const byPattern = new Map<string, Episode[]>();
    for (const episode of log) {
      const pattern = episode.metadata?.reasoningPattern as string | undefined;
      if (pattern) {
        const arr = byPattern.get(pattern) ?? [];
        arr.push(episode);
        byPattern.set(pattern, arr);
      }
    }

    for (const [pattern, episodes] of byPattern) {
      if (episodes.length >= 3) {
        data.candidates.push({ id: pattern, priority: episodes.length / log.length, episode: episodes[0]! });
      }
    }

    version++;
    lastUpdated = Date.now();
    stale = false;
  };

  return {
    name: 'EpisodeConsolidator',
    get version() {
      return version;
    },
    get lastUpdated() {
      return lastUpdated;
    },
    get stale() {
      return stale;
    },
    async refresh() {
      rebuild();
    },
    evict() {
      data.candidates = [];
      stale = true;
    },
    getData() {
      return data;
    },
    candidates() {
      return data.candidates;
    },
    consolidate(candidate: EpisodeCandidate): ConsolidationResult {
      return {
        summary: candidate.episode,
        merged: [candidate.id],
        scanned: 1,
      };
    },
  };
}

/** Analyzer fold view for data-driven registration. */
export interface AnalyzerFoldView<T> extends FoldView<T> {
  analyzeEpisode(): T;
  getAggregated(): T;
}

/** Analyzer definition for data-driven registration. */
interface AnalyzerDef<T> {
  name: string;
  initialData: T;
  emptyData: T;
  rebuild: (data: T, log: Episode[]) => void;
}

/** Factory for creating analyzer fold views with shared boilerplate. */
function createAnalyzer<T>(
  name: string,
  initialData: T,
  rebuild: (data: T, log: Episode[]) => void,
  emptyData: T,
  getLog: () => Episode[]
): AnalyzerFoldView<T> {
  let data = initialData;
  let version = 0;
  let lastUpdated = 0;
  let stale = true;

  const doRebuild = (): void => {
    rebuild(data, getLog());
    version++;
    lastUpdated = Date.now();
    stale = false;
  };

  return {
    name,
    get version() {
      return version;
    },
    get lastUpdated() {
      return lastUpdated;
    },
    get stale() {
      return stale;
    },
    async refresh() {
      doRebuild();
    },
    evict() {
      data = initialData;
      stale = true;
    },
    getData() {
      return data;
    },
    analyzeEpisode() {
      return emptyData;
    },
    getAggregated() {
      return data;
    },
  };
}

/** All analyzer definitions — single source of truth for analyzer views. */
const ANALYZER_DEFS: readonly AnalyzerDef<any>[] = [
  {
    name: 'CapabilitiesAnalyzer',
    initialData: { capabilityUsage: new Map<string, number>(), coverage: 0 } as {
      capabilityUsage: Map<string, number>;
      coverage: number;
    },
    emptyData: { capabilityUsage: new Map<string, number>(), coverage: 0 },
    rebuild: (data: { capabilityUsage: Map<string, number>; coverage: number }, log: Episode[]) => {
      data.capabilityUsage.clear();
      let totalCapabilities = 0;
      for (const episode of log) {
        const caps = (episode.metadata?.capabilities as string[]) ?? [];
        for (const cap of caps) {
          data.capabilityUsage.set(cap, (data.capabilityUsage.get(cap) ?? 0) + 1);
        }
        totalCapabilities += caps.length;
      }
      data.coverage = totalCapabilities > 0 ? totalCapabilities / log.length : 0;
    },
  },
  {
    name: 'ConstantsAnalyzer',
    initialData: { constantValues: new Map<string, { value: unknown; count: number }>() },
    emptyData: { constantValues: new Map<string, { value: unknown; count: number }>() },
    rebuild: (
      data: { constantValues: Map<string, { value: unknown; count: number }> },
      log: Episode[]
    ) => {
      data.constantValues.clear();
      for (const episode of log) {
        const constants = (episode.metadata?.constants as Record<string, unknown>) ?? {};
        for (const [key, value] of Object.entries(constants)) {
          const entry = data.constantValues.get(key) ?? { value, count: 0 };
          entry.count++;
          data.constantValues.set(key, entry);
        }
      }
    },
  },
  {
    name: 'CorrectionsAnalyzer',
    initialData: { corrections: [] as Array<{ from: string; to: string; confidence: number }> },
    emptyData: { corrections: [] as Array<{ from: string; to: string; confidence: number }> },
    rebuild: (
      data: { corrections: Array<{ from: string; to: string; confidence: number }> },
      log: Episode[]
    ) => {
      data.corrections = [];
      for (const episode of log) {
        const correction = episode.metadata?.correction as
          | { from: string; to: string; confidence: number }
          | undefined;
        if (correction) data.corrections.push(correction);
      }
    },
  },
  {
    name: 'PerformanceAnalyzer',
    initialData: { metrics: new Map<string, { mean: number; count: number }>() },
    emptyData: { metrics: new Map<string, { mean: number; count: number }>() },
    rebuild: (data: { metrics: Map<string, { mean: number; count: number }> }, log: Episode[]) => {
      data.metrics.clear();
      for (const episode of log) {
        const metrics = (episode.metadata as Record<string, number>) ?? {};
        for (const [key, value] of Object.entries(metrics)) {
          const entry = data.metrics.get(key) ?? { mean: 0, count: 0 };
          entry.mean = (entry.mean * entry.count + value) / (entry.count + 1);
          entry.count++;
          data.metrics.set(key, entry);
        }
      }
    },
  },
  {
    name: 'QualityAnalyzer',
    initialData: { qualityScores: [] as number[], meanQuality: 0 },
    emptyData: { qualityScores: [] as number[], meanQuality: 0 },
    rebuild: (data: { qualityScores: number[]; meanQuality: number }, log: Episode[]) => {
      data.qualityScores = log
        .map((e) => (e.metadata?.quality as number) ?? 0)
        .filter((q) => q > 0);
      data.meanQuality =
        data.qualityScores.length > 0
          ? data.qualityScores.reduce((a, b) => a + b, 0) / data.qualityScores.length
          : 0;
    },
  },
  {
    name: 'ReasoningPatternsAnalyzer',
    initialData: { patterns: new Map<string, number>() },
    emptyData: { patterns: new Map<string, number>() },
    rebuild: (data: { patterns: Map<string, number> }, log: Episode[]) => {
      data.patterns.clear();
      for (const episode of log) {
        const pattern = episode.metadata?.reasoningPattern as string | undefined;
        if (pattern) data.patterns.set(pattern, (data.patterns.get(pattern) ?? 0) + 1);
      }
    },
  },
  {
    name: 'ResourcesAnalyzer',
    initialData: {
      resourceUsage: new Map<string, { mean: number; peak: number; count: number }>(),
    },
    emptyData: { resourceUsage: new Map<string, { mean: number; peak: number; count: number }>() },
    rebuild: (
      data: { resourceUsage: Map<string, { mean: number; peak: number; count: number }> },
      log: Episode[]
    ) => {
      data.resourceUsage.clear();
      for (const episode of log) {
        const resources = (episode.metadata?.resources as Record<string, number>) ?? {};
        for (const [key, value] of Object.entries(resources)) {
          const entry = data.resourceUsage.get(key) ?? { mean: 0, peak: 0, count: 0 };
          entry.mean = (entry.mean * entry.count + value) / (entry.count + 1);
          entry.peak = Math.max(entry.peak, value);
          entry.count++;
          data.resourceUsage.set(key, entry);
        }
      }
    },
  },
  {
    name: 'TermPatternsAnalyzer',
    initialData: {
      termFrequency: new Map<string, number>(),
      coOccurrence: new Map<string, Map<string, number>>(),
    },
    emptyData: {
      termFrequency: new Map<string, number>(),
      coOccurrence: new Map<string, Map<string, number>>(),
    },
    rebuild: (
      data: { termFrequency: Map<string, number>; coOccurrence: Map<string, Map<string, number>> },
      log: Episode[]
    ) => {
      data.termFrequency.clear();
      data.coOccurrence.clear();
      for (const episode of log) {
        const terms = episode.context?.map((t) => t.toString()) ?? [];
        for (const term of terms) {
          data.termFrequency.set(term, (data.termFrequency.get(term) ?? 0) + 1);
        }
        for (let i = 0; i < terms.length - 1; i++) {
          const co = data.coOccurrence.get(terms[i]!) ?? new Map();
          co.set(terms[i + 1]!, (co.get(terms[i + 1]!) ?? 0) + 1);
          data.coOccurrence.set(terms[i]!, co);
        }
      }
    },
  },
];

/** Generated analyzer view creators — one per definition. */
export interface CapabilitiesAnalyzerData {
  capabilityUsage: Map<string, number>;
  coverage: number;
}

/** Generated analyzer view creator for CapabilitiesAnalyzer. */
export function createCapabilitiesAnalyzerView(getLog: () => Episode[]) {
  const def = ANALYZER_DEFS[0]!;
  return createAnalyzer(def.name, def.initialData, def.rebuild, def.emptyData, getLog);
}

export interface ConstantsAnalyzerData {
  constantValues: Map<string, { value: unknown; count: number }>;
}

/** Generated analyzer view creator for ConstantsAnalyzer. */
export function createConstantsAnalyzerView(getLog: () => Episode[]) {
  const def = ANALYZER_DEFS[1]!;
  return createAnalyzer(def.name, def.initialData, def.rebuild, def.emptyData, getLog);
}

export interface CorrectionsAnalyzerData {
  corrections: Array<{ from: string; to: string; confidence: number }>;
}

/** Generated analyzer view creator for CorrectionsAnalyzer. */
export function createCorrectionsAnalyzerView(getLog: () => Episode[]) {
  const def = ANALYZER_DEFS[2]!;
  return createAnalyzer(def.name, def.initialData, def.rebuild, def.emptyData, getLog);
}

export interface PerformanceAnalyzerData {
  metrics: Map<string, { mean: number; count: number }>;
}

/** Generated analyzer view creator for PerformanceAnalyzer. */
export function createPerformanceAnalyzerView(getLog: () => Episode[]) {
  const def = ANALYZER_DEFS[3]!;
  return createAnalyzer(def.name, def.initialData, def.rebuild, def.emptyData, getLog);
}

export interface QualityAnalyzerData {
  qualityScores: number[];
  meanQuality: number;
}

/** Generated analyzer view creator for QualityAnalyzer. */
export function createQualityAnalyzerView(getLog: () => Episode[]) {
  const def = ANALYZER_DEFS[4]!;
  return createAnalyzer(def.name, def.initialData, def.rebuild, def.emptyData, getLog);
}

export interface ReasoningPatternsAnalyzerData {
  patterns: Map<string, number>;
}

/** Generated analyzer view creator for ReasoningPatternsAnalyzer. */
export function createReasoningPatternsAnalyzerView(getLog: () => Episode[]) {
  const def = ANALYZER_DEFS[5]!;
  return createAnalyzer(def.name, def.initialData, def.rebuild, def.emptyData, getLog);
}

export interface ResourcesAnalyzerData {
  resourceUsage: Map<string, { mean: number; peak: number; count: number }>;
}

/** Generated analyzer view creator for ResourcesAnalyzer. */
export function createResourcesAnalyzerView(getLog: () => Episode[]) {
  const def = ANALYZER_DEFS[6]!;
  return createAnalyzer(def.name, def.initialData, def.rebuild, def.emptyData, getLog);
}

export interface TermPatternsAnalyzerData {
  termFrequency: Map<string, number>;
  coOccurrence: Map<string, Map<string, number>>;
}

/** Generated analyzer view creator for TermPatternsAnalyzer. */
export function createTermPatternsAnalyzerView(getLog: () => Episode[]) {
  const def = ANALYZER_DEFS[7]!;
  return createAnalyzer(def.name, def.initialData, def.rebuild, def.emptyData, getLog);
}

/** Fold view registry. */
export class FoldViewRegistry {
  private views = new Map<string, FoldView<any>>();

  register(view: FoldView<any>): void {
    this.views.set(view.name, view);
  }

  get<T extends FoldView<any>>(name: string): T | undefined {
    return this.views.get(name) as T | undefined;
  }

  async refreshAll(): Promise<void> {
    for (const view of this.views.values()) {
      await view.refresh();
    }
  }

  evictAll(): void {
    for (const view of this.views.values()) {
      view.evict();
    }
  }

  clear(): void {
    this.views.clear();
  }
}

/** Create a complete fold view registry with all standard views. */
export function createFoldViewRegistry(
  getLog: () => Episode[],
  embeddingGenerator: any
): FoldViewRegistry {
  const registry = new FoldViewRegistry();

  registry.register(createCausalIndexView(getLog));
  registry.register(createConceptGraphView(getLog));
  registry.register(createAssociativeMemoryView(getLog));
  registry.register(createEmbeddingLayerView(getLog, embeddingGenerator));
  registry.register(createEpisodeConsolidatorView(getLog));

  // Register all analyzer views from the single source of truth
  for (const def of ANALYZER_DEFS) {
    const creator = (getLog: () => Episode[]) =>
      createAnalyzer(def.name, def.initialData, def.rebuild, def.emptyData, getLog);
    registry.register(creator(getLog));
  }

  return registry;
}

/** Refresh all views. */
export async function refreshAllViews(registry: FoldViewRegistry): Promise<void> {
  await registry.refreshAll();
}

/** Evict all views (forgetting). */
export function evictAllViews(registry: FoldViewRegistry): void {
  registry.evictAll();
}