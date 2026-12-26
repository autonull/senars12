import { z } from 'zod';
import { positiveInt } from './boundary';
/**
 * Canonical field shape for LM settings — shared by @senars/nar/lm (LMSettings),
 * src/config (senars.config.json `lm` block), and tooling/config UIs.
 * Exported as a raw shape so consumers compose it with their own zod version.
 */
export const lmSettingsShape = {
  provider: z.string().optional(),
  /** Named preset: auto | cloud-quality | local-private | ollama. */
  profile: z.string().optional(),
  model: z.string().optional(),
  fastModel: z.string().optional(),
  structuredModel: z.string().optional(),
  compactModel: z.string().optional(),
  baseUrl: z.string().optional(),
  ollamaHost: z.string().optional(),
  apiKeyEnv: z.string().optional(),
  /** llama.cpp server host (llama-server native API). */
  llamacppHost: z.string().optional(),
  /** Embedded llama.cpp: path to a GGUF model file. */
  llamacppModelPath: z.string().optional(),
  /** Embedded llama.cpp: GPU backend (`auto` | `cuda` | `metal` | `vulkan` | `false`). */
  llamacppGpu: z.union([z.enum(['auto', 'cuda', 'metal', 'vulkan']), z.literal(false)]).optional(),
  /** Embedded llama.cpp: layers to offload (`max` or a count). */
  llamacppGpuLayers: z.union([z.number(), z.literal('max')]).optional(),
  /** Embedded llama.cpp: context window size. */
  llamacppContextSize: z.number().optional(),
  /** Embedded llama.cpp: batch size. */
  llamacppBatchSize: z.number().optional(),
  /** Embedded llama.cpp: parallel sequences. */
  llamacppSequences: z.number().optional(),
  /** Embedded llama.cpp: flash attention. */
  llamacppFlashAttention: z.boolean().optional(),
  /** Hard offline switch — never probe or reach the network. */
  offline: z.boolean().optional(),
  /** Disable thinking-model reasoning traces (Qwen3 etc.). */
  disableThinking: z.boolean().optional(),
  quantized: z.boolean().optional(),
  cacheDir: z.string().optional(),
  /** Per-provider circuit breaker settings. */
  circuitBreaker: z
    .record(
      z.string(),
      z.object({
        failureThreshold: positiveInt.optional(),
        resetTimeoutMs: positiveInt.optional(),
        successThreshold: positiveInt.optional(),
      })
    )
    .optional(),
  /** Independent backup provider/model for refusal, timeout and error fallback (§5.7). */
  backupProvider: z.string().optional(),
  backupModel: z.string().optional(),
  /** Tool-call policy for single-step provider requests. */
  toolChoice: z.enum(['required', 'auto']).optional(),
  /** Independent first-token, stall and total watchdogs. */
  timeouts: z
    .object({
      firstTokenMs: positiveInt.optional(),
      stallMs: positiveInt.optional(),
      totalMs: positiveInt.optional(),
    })
    .optional(),
} as const;

/** Canonical LM settings schema (composed from the raw shape). */
export const lmSettingsSchema = z.object(lmSettingsShape);

/** Upstream-aligned provider resilience defaults (TODO.iter.1.md §5.8–§5.9). */
export const lmResilienceDefaults = {
  backupProvider: '',
  backupModel: '',
  toolChoice: 'required' as const,
  timeouts: { firstTokenMs: 30_000, stallMs: 10_000, totalMs: 500_000 },
};

export const lmResilienceSchema = z.object({
  backupProvider: z.string().default(lmResilienceDefaults.backupProvider),
  backupModel: z.string().default(lmResilienceDefaults.backupModel),
  toolChoice: z.enum(['required', 'auto']).default(lmResilienceDefaults.toolChoice),
  timeouts: z
    .object({
      firstTokenMs: positiveInt.default(lmResilienceDefaults.timeouts.firstTokenMs),
      stallMs: positiveInt.default(lmResilienceDefaults.timeouts.stallMs),
      totalMs: positiveInt.default(lmResilienceDefaults.timeouts.totalMs),
    })
    .default({ ...lmResilienceDefaults.timeouts }),
});

export type LMSettingsShape = {
  [K in keyof typeof lmSettingsShape]: z.infer<(typeof lmSettingsShape)[K]>;
};
