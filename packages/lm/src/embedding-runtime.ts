/**
 * The embedding runtime's view of provider settings.
 *
 * `nar/src/memory/embedding.ts` owns the embedder and declares what it is
 * allowed to know about its host (`EmbeddingRuntime`); this is the one place
 * that answers. Keeping the read here is what lets the core stop importing the
 * induction layer for a configuration value (TODO29.a §5.2).
 */

import { basename } from 'node:path';
import {
  createEmbeddingGenerator,
  type EmbeddingGenerator,
  type EmbeddingGeneratorConfig,
  type EmbeddingRuntime,
  type EmbeddingRuntimeSource,
} from '@senars/memory/embedding';
import { embeddedLlamaConfigured } from './env-config';
import { detectDevice, getLMSettings } from './providers';
import { LlamaCppEmbeddingGenerator } from './providers/embedded-embedding';

export const embeddingRuntime = (): EmbeddingRuntime => {
  try {
    const settings = getLMSettings();
    return {
      provider: settings.provider,
      device: detectDevice(),
      dtype: settings.dtype,
      quantized: settings.quantized,
      cacheDir: settings.cacheDir,
    };
  } catch {
    // No provider configured (ADR 0013): embeddings ride the default runtime
    // (transformers generator, lazy) — a settings read must not throw here.
    return { provider: 'none', device: 'cpu', dtype: 'fp32' };
  }
};

/**
 * Pick the real embedder for the active provider. The core cannot: naming the
 * embedded llama.cpp generator would make `memory/` import the induction layer.
 * A `llamacpp-embedded` deployment embeds with the loaded GGUF; every other
 * posture rides `createEmbeddingGenerator` (transformers). No mock posture
 * anywhere (ADR 0013): `MockEmbeddingGenerator` is a test-only double.
 */
export const resolveEmbeddingGenerator = (
  runtime: EmbeddingRuntimeSource = embeddingRuntime,
  config?: Partial<EmbeddingGeneratorConfig>
): EmbeddingGenerator => {
  const modelPath = getLMSettings().llamacppModelPath;
  const ggufConfigured = Boolean(modelPath) || embeddedLlamaConfigured();
  if (runtime().provider !== 'llamacpp-embedded' || !ggufConfigured) {
    return createEmbeddingGenerator(runtime, config);
  }
  return new LlamaCppEmbeddingGenerator(modelPath ? basename(modelPath) : 'llamacpp-embedded');
};
