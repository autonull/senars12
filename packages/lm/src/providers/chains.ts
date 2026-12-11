import type { LMTask } from '@senars/types/llm';
import { unique } from '@senars/util/collections';
import { errMsg } from '@senars/util/error';
import type { LanguageModel } from 'ai';
import { SenarsError } from '@senars/errors/senars-error';
import type { LMSettings } from '../env-config';
import { cloudApiKey } from '../env-config';
import { getProviderRuntime, type LMProviderName, type ProviderRuntime } from '../provider-runtime';
import { latencyClassOf } from './capabilities';
import type { SeNARSModelId, SeNARSRegistry } from './model-factory';
import { type ModelReliability, pickModel } from './routing';
import { getLMSettings, getLmProvider } from './settings';

/**
 * One rung per (provider, task) the model factory registers.
 *
 * `Record<LMTask, …>` is what makes this table honest rather than merely
 * populated: the type used to say three tiers while the factory built four, so
 * `compact` had no rung anywhere and asking for it threw out of the `??` ladder
 * in {@link getModelChain} instead of failing with the message two lines below it.
 * Every id here must be one `createSeNARSRegistry()` can answer for.
 */
const CHAINS: Record<LMProviderName, Record<LMTask, SeNARSModelId[]>> = {
  transformers: {
    quality: ['builtin:quality'],
    fast: ['builtin:fast'],
    structured: ['builtin:structured'],
    compact: ['builtin:compact'],
  },
  llamacpp: {
    // Explicit provider: authoritative, no silent CPU fallback rungs.
    quality: ['llamacpp:quality'],
    fast: ['llamacpp:fast'],
    structured: ['llamacpp:structured'],
    compact: ['llamacpp:compact'],
  },
  'llamacpp-embedded': {
    // Embedded provider: authoritative, no silent CPU fallback rungs.
    quality: ['llamacpp-embedded:quality'],
    fast: ['llamacpp-embedded:fast'],
    structured: ['llamacpp-embedded:structured'],
    compact: ['llamacpp-embedded:compact'],
  },
  anthropic: {
    quality: ['cloud:quality', 'builtin:quality'],
    fast: ['cloud:fast', 'builtin:compact'],
    structured: ['cloud:structured', 'builtin:compact'],
    compact: ['cloud:compact', 'builtin:compact'],
  },
  openai: {
    quality: ['cloud:quality', 'builtin:quality'],
    fast: ['cloud:fast', 'builtin:compact'],
    structured: ['cloud:structured', 'builtin:compact'],
    compact: ['cloud:compact', 'builtin:compact'],
  },
  'openai-compatible': {
    quality: ['cloud:quality', 'builtin:quality'],
    fast: ['cloud:fast', 'builtin:compact'],
    structured: ['cloud:structured', 'builtin:compact'],
    compact: ['cloud:compact', 'builtin:compact'],
  },
  webllm: {
    quality: ['webllm:quality', 'builtin:quality', 'builtin:compact'],
    fast: ['webllm:fast', 'builtin:compact'],
    structured: ['webllm:quality', 'builtin:compact'],
    compact: ['webllm:compact', 'builtin:compact'],
  },
};

export function getModelChain(
  provider: LMProviderName,
  task: LMTask,
  rt: ProviderRuntime = getProviderRuntime()
): SeNARSModelId[] {
  const policy = rt.routing;
  const c = policy?.candidates;
  if (c?.length) {
    const obj = policy?.objectives?.[task];
    const offlineOnly = obj?.offlineOnly ?? policy?.offlineOnly;
    const maxLatencyMs = obj?.maxLatencyMs ?? policy?.maxLatencyMs;
    // demoted candidates sink to the back of the chain (session-level)
    const ordered = [...c].sort(
      (a, b) => Number(rt.demotions.has(a)) - Number(rt.demotions.has(b))
    );
    const candidates = [...ordered, 'builtin:compact'].filter(
      (id) =>
        !(offlineOnly && !id.startsWith('builtin:')) &&
        !(maxLatencyMs !== undefined && latencyClassOf(id) === 'slow')
    );
    return unique(candidates) as SeNARSModelId[];
  }
  // AI SDK may suffix provider names (e.g. 'llamacpp.chat') — normalize to the base key.
  const base = (provider.split('.')[0] ?? provider) as LMProviderName;
  const chain = CHAINS[base]?.[task] ?? CHAINS[getLmProvider()]?.[task];
  if (!chain) {
    throw new SenarsError(
      `No model chain for provider "${provider}" (task "${task}"). Configure a supported LM_PROVIDER (ADR 0013: no mock rung), or run \`pnpm fetch:model\` for a local GGUF.`,
      'VALIDATION_ERROR'
    );
  }
  return chain;
}

export function getModelForTask(
  registry: SeNARSRegistry,
  task: LMTask,
  settings?: LMSettings,
  stats?: ModelReliability,
  /** H2/X16: explicit per-call model id (e.g. 'cloud:quality') — bypasses the chain. */
  modelOverride?: string,
  rt: ProviderRuntime = getProviderRuntime()
): LanguageModel {
  if (modelOverride) {
    // Unknown ids throw here — no silent failover (routing honesty rules).
    const model = registry.languageModel(
      modelOverride as Parameters<SeNARSRegistry['languageModel']>[0]
    );
    rt.lastDecision = { task, modelId: modelOverride, reason: 'primary' };
    return model;
  }
  const chain = getModelChain(settings?.provider ?? getLmProvider(), task, rt);
  // R4/R5: success-rate-aware reordering within the resolved chain (failsafe rungs stay
  // guaranteed by pickModel's deterministic tie-breaking and the appended ladder).
  const ordered = (stats ? pickModel(chain, {}, stats).map((c) => c.id) : chain) as SeNARSModelId[];
  const failures: string[] = [];
  for (const [i, id] of ordered.entries()) {
    try {
      const model = registry.languageModel(id);
      rt.lastDecision = { task, modelId: id, reason: i === 0 ? 'primary' : 'failover' };
      return model;
    } catch (error) {
      failures.push(`${id}: ${errMsg(error)}`);
    }
  }
  throw new SenarsError(
    `No model available for task: ${task} (tried ${ordered.length}: ${failures.join('; ')}). Run \`pnpm fetch:model\` for a local GGUF or configure LM_PROVIDER / LM_LLAMACPP_MODEL.`,
    'OPERATION_ERROR'
  );
}

export function getQualityModel(registry: SeNARSRegistry): LanguageModel {
  return getModelForTask(registry, 'quality');
}

export const hasCloudCredentials = (settings?: LMSettings): boolean =>
  Boolean(cloudApiKey((settings ?? getLMSettings()).apiKeyEnv));
