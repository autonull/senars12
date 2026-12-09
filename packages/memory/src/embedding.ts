import { TransformersJSEmbeddingModel } from '@browser-ai/transformers-js';
import { l2Normalize } from '@senars/util/similarity';

export interface EmbeddingGenerator {
  dimension: number;
  /** The model's identity for provenance; absent for a generator with none. */
  readonly modelId?: string;

  generate(text: string): Promise<number[]>;
}

export interface EmbeddingGeneratorConfig {
  modelId: string;
  dimension: number;
}

/**
 * What the embedding runtime is allowed to know about its host, in core
 * vocabulary. A *function*, not a value: provider settings are read at first
 * use rather than at construction, so a settings change between two embeddings
 * is picked up without rebuilding the generator.
 *
 * The composition root supplies it (`lm/providers` owns the settings); the core
 * has no way to read them itself without importing the induction layer, which is
 * the edge this type exists to remove (TODO29.a §5.2).
 */
export interface EmbeddingRuntime {
  readonly provider: string;
  readonly device: string;
  readonly dtype?: string;
  readonly quantized?: boolean;
  readonly cacheDir?: string;
}

export type EmbeddingRuntimeSource = () => EmbeddingRuntime;

/**
 * What the core can know with no composition root bound: no provider is
 * configured. The transformers generator loads lazily on first `generate()`,
 * so a bare `new Memory()` still pulls no runtime into the process.
 */
export const DEFAULT_EMBEDDING_RUNTIME: EmbeddingRuntime = {
  provider: 'none',
  device: 'cpu',
  dtype: 'fp32',
};

export const DEFAULT_EMBEDDING_MODEL_ID = 'Xenova/all-MiniLM-L6-v2';
export const DEFAULT_EMBEDDING_DIMENSION = 384;

export class TransformersEmbeddingGenerator implements EmbeddingGenerator {
  readonly dimension: number;
  readonly modelId: string;
  private model: TransformersJSEmbeddingModel | null = null;

  constructor(
    private readonly runtime: EmbeddingRuntimeSource,
    modelId: string = DEFAULT_EMBEDDING_MODEL_ID,
    dimension: number = DEFAULT_EMBEDDING_DIMENSION
  ) {
    this.modelId = modelId;
    this.dimension = dimension;
  }

  async generate(text: string): Promise<number[]> {
    if (!this.model) {
      // Embeddings ride the same settings rails (device/dtype/cacheDir) as chat models.
      const settings = this.runtime();
      this.model = new TransformersJSEmbeddingModel(this.modelId, {
        device: settings.device,
        dtype: settings.dtype ?? (settings.quantized ? 'q4' : 'fp32'),
        ...(settings.cacheDir ? { cacheDir: settings.cacheDir } : {}),
        normalize: true,
        pooling: 'mean',
      } as never);
    }

    const result = await this.model.doEmbed({ values: [text] });
    return result.embeddings[0] ?? [];
  }
}

export class MockEmbeddingGenerator implements EmbeddingGenerator {
  readonly modelId = 'mock';
  constructor(readonly dimension: number = DEFAULT_EMBEDDING_DIMENSION) {}

  async generate(text: string): Promise<number[]> {
    const embedding = new Array(this.dimension).fill(0);
    for (let i = 0; i < text.length; i++) {
      embedding[i % this.dimension] += text.charCodeAt(i) / 256;
    }
    return l2Normalize(embedding);
  }
}

/**
 * The transformers (`MiniLM`) generator is the only real embedder *here*. The
 * embedded llama.cpp provider has its own real generator, chosen outside the
 * core by `resolveEmbeddingGenerator` (`lm/embedding-runtime`) — this module
 * cannot name it without the core importing the induction layer.
 * `MockEmbeddingGenerator` above is a test-only double: direct construction
 * only, never a factory default (ADR 0013).
 */
export function createEmbeddingGenerator(
  runtime: EmbeddingRuntimeSource = () => DEFAULT_EMBEDDING_RUNTIME,
  config?: Partial<EmbeddingGeneratorConfig>
): EmbeddingGenerator {
  return new TransformersEmbeddingGenerator(runtime, config?.modelId, config?.dimension);
}

export { cosine as cosineSimilarity } from '@senars/util/similarity';
