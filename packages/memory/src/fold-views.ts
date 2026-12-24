/**
 * Fold-Derived Memory Views — materialized views of memory indexes derived from the event log.
 *
 * These replace the private stores of CausalIndex, ConceptGraph, Associative/EmbeddingLayer,
 * and EpisodeConsolidator with fold views that preserve every query surface.
 * Forgetting/archive → view eviction.
 */

import type { Episode } from '@senars/types/episodic-memory';
import type { Term } from '@senars/terms/index';
import { atom } from '@senars/terms/index';
import { cosineNormalized } from '@senars/util/similarity';
import { createAnalyzerViews } from './fold-analyzers';
import { type FoldView, createViewBase } from './fold-view-base';
import type { RecallHit } from './associative';
import type { CoActivationEdge } from './ConceptGraph';
import type { ConsolidationResult, EpisodeCandidate } from './episode-consolidator';
import type { IndexedEmbedding } from './links/EmbeddingLayer';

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
  };

  return Object.assign(
    createViewBase('CausalIndex', data, rebuild, () => {
      data.byCauses.clear();
      data.byConsequences.clear();
    }),
    {
      causedBy(id: string) {
        return data.byCauses.get(id) ?? [];
      },
      leadingTo(id: string) {
        return data.byConsequences.get(id) ?? [];
      },
    }
  );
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

  const rebuild = (): void => {
    const log = getLog();
    data.edges = [];
    data.adjacency.clear();
    const byKey = new Map<string, CoActivationEdge>();

    for (const episode of log) {
      const terms = episode.context?.map((t) => t.toString()) ?? [];
      for (let i = 0; i < terms.length - 1; i++) {
        const source = terms[i]!;
        const target = terms[i + 1]!;
        const key = EDGE_KEY(source, target);
        let edge = byKey.get(key);
        if (!edge) {
          edge = {
            sourceTerm: atom(source),
            targetTerm: atom(target),
            weight: 0,
            evidenceCount: 0,
            lastUpdated: Date.now(),
          };
          byKey.set(key, edge);
          data.edges.push(edge);
        }
        edge.evidenceCount++;
        edge.weight = Math.log(1 + edge.evidenceCount);
      }
    }
    for (const edge of data.edges) {
      const sourceKey = edge.sourceTerm?.toString() ?? '';
      const arr = data.adjacency.get(sourceKey) ?? [];
      arr.push(edge);
      data.adjacency.set(sourceKey, arr);
    }
  };

  return Object.assign(
    createViewBase('ConceptGraph', data, rebuild, () => {
      data.edges = [];
      data.adjacency.clear();
    }),
    {
      neighbors(term: Term, depth = 1): CoActivationEdge[] {
        const visited = new Set<string>();
        const result: CoActivationEdge[] = [];
        const queue: { key: string; remaining: number }[] = [
          { key: term.toString(), remaining: depth },
        ];

        while (queue.length > 0) {
          const { key, remaining } = queue.shift()!;
          if (visited.has(key)) continue;
          visited.add(key);
          if (remaining <= 0) continue;
          for (const edge of data.adjacency.get(key) ?? []) {
            result.push(edge);
            queue.push({ key: edge.targetTerm.toString(), remaining: remaining - 1 });
          }
        }
        return result;
      },
      subgraph(terms: Term[]): CoActivationEdge[] {
        const termKeys = new Set(terms.map((t) => t.toString()));
        return data.edges.filter(
          (e) =>
            termKeys.has(e.targetTerm.toString()) ||
            (e.sourceTerm !== undefined && termKeys.has(e.sourceTerm.toString()))
        );
      },
    }
  );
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
  };

  return Object.assign(
    createViewBase('AssociativeMemory', data, rebuild, () => data.index.clear()),
    {
      recall(cue: Term, limit = 10): RecallHit[] {
        const termKey = cue.toString();
        return (data.index.get(termKey) ?? []).slice(0, limit);
      },
    }
  );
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
  };

  return Object.assign(
    createViewBase('EmbeddingLayer', data, rebuild, () => data.embeddings.clear()),
    {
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
    }
  );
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

  };

  return Object.assign(
    createViewBase('EpisodeConsolidator', data, rebuild, () => {
      data.candidates = [];
    }),
    {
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
    }
  );
}

/** Re-export analyzer fold views from their focused module. */
export * from './fold-analyzers';
export type { FoldView } from './fold-view-base';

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

  for (const view of createAnalyzerViews(getLog)) {
    registry.register(view as FoldView<unknown>);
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