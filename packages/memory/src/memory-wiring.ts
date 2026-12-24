import { NullAttentionModel } from '@senars/strategies/attention/NullAttentionModel';
import type { AttentionModel } from '@senars/strategies/types';
import { LINK } from '@senars/util/constants';
import { AssociativeRegistry } from './associative';
import { DEFAULT_MEMORY_CONFIG, type MemoryConfig, type ResolvedMemoryConfig } from './config';
import { createEmbeddingGenerator } from './embedding';
import { Focus } from './focus';
import { Archive, Forgetting } from './lifecycle';
import { EmbeddingLayer } from './links/EmbeddingLayer';
import { LinkManager } from './links/LinkManager';
import { MemoryIndex } from './memory-index';

/** Stateless, so one instance serves every memory that was not given a model. */
const NULL_ATTENTION = new NullAttentionModel();

export interface MemoryComponents {
  readonly config: ResolvedMemoryConfig;
  readonly attentionModel: AttentionModel;
  readonly index: MemoryIndex;
  readonly focus: Focus;
  readonly archive: Archive;
  readonly forgetting: Forgetting;
  readonly linkManager: LinkManager;
  readonly associative: AssociativeRegistry;
}

export function createMemoryComponents(
  config: MemoryConfig = DEFAULT_MEMORY_CONFIG,
  options?: { attentionModel?: AttentionModel }
): MemoryComponents {
  const resolved = { ...DEFAULT_MEMORY_CONFIG, ...config };
  const attentionModel = options?.attentionModel ?? NULL_ATTENTION;
  const index = new MemoryIndex({
    enableAtomicIndex: resolved.enableIndexing,
    enableTemporalIndex: resolved.enableIndexing,
  });
  const focus = new Focus({ maxConcepts: resolved.focusMaxConcepts });
  const archive = new Archive({ maxArchivedConcepts: resolved.archiveMaxConcepts });
  const forgetting = new Forgetting(resolved.forgettingPolicy);
  const linkManager = new LinkManager({
    defaultCapacity: resolved.linkCapacity,
    // One term-keyed layer; semantic similarity lives in the EmbeddingLayer.
    layers: { term: resolved.termLinkCapacity },
    forgetPolicy: resolved.linkForgetPolicy,
    globalDecayRate: resolved.linkDecayRate,
    rng: resolved.bag.rng,
    clock: resolved.bag.clock,
  });
  const associative = new AssociativeRegistry((name) => linkManager.getLayer(name));

  if (config.enableEmbeddingLayer) {
    const embeddingLayer = new EmbeddingLayer({
      capacity: resolved.semanticLinkCapacity,
      similarityThreshold: LINK.SEMANTIC_MIN_SIMILARITY,
      maxLinksPerConcept: 20,
      generator: config.embeddingGenerator ?? createEmbeddingGenerator(),
    });
    linkManager.setLayer('embedding', embeddingLayer);
  }

  return { config: resolved, attentionModel, index, focus, archive, forgetting, linkManager, associative };
}
