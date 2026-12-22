/**
 * Fold Links — LinkPort projection over the semantic fold's link manager.
 *
 * Mutations become log appends (fire-and-forget).
 */

import type { Term } from '@senars/terms';
import type { ConceptGraph } from '../ConceptGraph';
import type { EpisodicMemory } from '../EpisodicMemory';
import type { Layer } from '../links/Layer';
import type { LinkEntry, LinkType } from '../links/types';
import type { LinkPort } from '../ports/index';
import { logLinkAdded, logLinkRemoved } from './episodic';
import type { SemanticFold } from './semantic';

/** Read accessor for the lazily built semantic fold. */
export type SemanticRef = () => SemanticFold | undefined;

/** Queue for fire-and-forget log appends. */
export type AppendQueue = (append: () => Promise<void>) => void;

/** LinkPort projection delegating to the semantic fold's link manager. */
export class FoldLinks implements LinkPort {
  readonly #semantic: SemanticRef;
  readonly #log: EpisodicMemory;
  readonly #enqueue: AppendQueue;

  constructor(semantic: SemanticRef, log: EpisodicMemory, enqueue: AppendQueue) {
    this.#semantic = semantic;
    this.#log = log;
    this.#enqueue = enqueue;
  }

  links(): LinkPort {
    const semantic = this.#semantic();
    if (!semantic) throw new Error('Semantic fold not initialized');
    return semantic.getLinkManager();
  }

  attachConceptGraph(graph: ConceptGraph): ConceptGraph {
    const semantic = this.#semantic();
    if (!semantic) return graph;
    semantic.getLinkManager().setLayer('graph', graph as never);
    return graph;
  }

  getLinks(
    sourceTerm: Term,
    options?: { layer?: string; type?: LinkType; minPriority?: number; maxResults?: number }
  ): LinkEntry[] {
    const semantic = this.#semantic();
    if (!semantic) return [];
    return semantic.getLinkManager().getLinks(sourceTerm, options);
  }

  getLinkPriority(sourceTerm: Term, targetTerm: Term, layerName = 'term'): number {
    const semantic = this.#semantic();
    if (!semantic) return 0;
    return semantic.getLinkManager().getLinkPriority(sourceTerm, targetTerm, layerName);
  }

  addLink(
    sourceTerm: Term,
    targetTerm: Term,
    options?: { layer?: string; type?: LinkType; priority?: number }
  ): LinkEntry | null {
    const semantic = this.#semantic();
    if (!semantic) return null;
    const layer = options?.layer ?? 'term';
    const priority = options?.priority ?? 1.0;

    const entry = semantic.getLinkManager().addLink(sourceTerm, targetTerm, { layer, priority });
    if (!entry) return null;

    this.#enqueue(logLinkAdded(this.#log, sourceTerm, targetTerm, layer, priority));

    return entry;
  }

  removeByTerm(sourceTerm: Term, targetTerm: Term, type?: LinkType): boolean {
    const semantic = this.#semantic();
    if (!semantic) return false;
    const layer = 'term';
    const removed = semantic.getLinkManager().removeByTerm(sourceTerm, targetTerm, type);
    if (removed) {
      this.#enqueue(logLinkRemoved(this.#log, sourceTerm, targetTerm, layer));
    }
    return removed;
  }

  removeAllLinksForTerm(term: Term): void {
    const semantic = this.#semantic();
    if (!semantic) return;
    semantic.getLinkManager().removeAllLinksForTerm(term);
  }

  getLayer(name: string): Layer | undefined {
    const semantic = this.#semantic();
    if (!semantic) return undefined;
    return semantic.getLinkManager().getLayer(name);
  }

  setLayer(name: string, layer: Layer): void {
    const semantic = this.#semantic();
    if (!semantic) return;
    semantic.getLinkManager().setLayer(name, layer);
  }

  applyDecay(decayRate?: number): void {
    const semantic = this.#semantic();
    if (!semantic) return;
    semantic.getLinkManager().applyDecay(decayRate);
  }
}
