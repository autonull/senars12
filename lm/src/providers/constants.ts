/** Canonical list of supported LM provider names. */
export const LM_PROVIDER_NAMES = [
  'transformers',
  'llamacpp',
  'llamacpp-embedded',
  'anthropic',
  'openai',
  'openai-compatible',
  'webllm',
  'mock',
] as const;

export type LMProviderName = (typeof LM_PROVIDER_NAMES)[number];
