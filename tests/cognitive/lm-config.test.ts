import {
  configureLM,
  getLmProvider,
  getModelChain,
  getModelForTask,
  resolveActiveProvider,
  resolveLMConfig,
  resolveLMSettings,
  setRouting,
} from '@senars/lm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const ENV_KEYS = [
  'LM_PROVIDER',
  'SENARS_LM_PROVIDER',
  'LM_MODEL',
  'SENARS_LM_MODEL',
  'LM_FAST_MODEL',
  'LM_STRUCTURED_MODEL',
  'LM_COMPACT_MODEL',
  'LM_BASE_URL',
  'OLLAMA_HOST',
  'LM_API_KEY',
  'ANTHROPIC_API_KEY',
  'OPENAI_API_KEY',
  'LM_LLAMACPP_GPU',
];

const clearLMEnv = () => {
  for (const k of ENV_KEYS) delete process.env[k];
};

describe('LM settings resolution', () => {
  beforeEach(() => {
    clearLMEnv();
    configureLM({ provider: 'transformers' });
  });

  afterEach(() => {
    clearLMEnv();
    configureLM({ provider: 'transformers' });
  });

  it('defaults to the embedded local provider — never a silent mock (ADR 0013)', () => {
    expect(resolveLMSettings()).toMatchObject({ provider: 'llamacpp-embedded' });
    expect(resolveLMConfig()).toMatchObject({ provider: 'llamacpp-embedded' });
  });

  it("env overrides file config ('ollama' is a deprecated alias for openai-compatible)", () => {
    process.env.LM_PROVIDER = 'ollama';
    process.env.LM_MODEL = 'llama3.1:8b';
    process.env.OLLAMA_HOST = 'http://localhost:1234';
    const s = resolveLMSettings({ provider: 'openai', model: 'gpt-4o-mini' });
    expect(s).toMatchObject({
      provider: 'openai-compatible',
      model: 'llama3.1:8b',
      baseUrl: 'http://localhost:1234/v1',
    });
  });

  it('file config fills gaps left by env', () => {
    process.env.LM_PROVIDER = 'openai-compatible';
    process.env.LM_MODEL = 'my-model';
    const s = resolveLMSettings({
      provider: 'openai',
      model: 'ignored',
      baseUrl: 'https://gateway.example/v1',
      compactModel: 'compact-1',
      quantized: true,
    });
    expect(s).toMatchObject({
      provider: 'openai-compatible',
      model: 'my-model',
      baseUrl: 'https://gateway.example/v1',
      compactModel: 'compact-1',
      quantized: true,
    });
  });

  it('rejects unknown providers with a specific error', () => {
    expect(() => resolveLMSettings({ provider: 'nope' })).toThrow(/Invalid LM provider/);
  });

  it('reads the GPU backend as a setting, and ignores a value it cannot implement', () => {
    for (const [text, expected] of [
      ['cuda', 'cuda'],
      ['metal', 'metal'],
      ['vulkan', 'vulkan'],
      ['auto', 'auto'],
      ['false', false],
    ] as const) {
      process.env.LM_LLAMACPP_GPU = text;
      expect(resolveLMSettings().llamacppGpu).toBe(expected);
    }
    process.env.LM_LLAMACPP_GPU = 'cuad';
    expect(resolveLMSettings().llamacppGpu).toBeUndefined();
    delete process.env.LM_LLAMACPP_GPU;
    expect(resolveLMSettings().llamacppGpu).toBeUndefined();
  });

  it('configureLM installs settings used by getLmProvider', () => {
    configureLM({ provider: 'llamacpp' });
    expect(getLmProvider()).toBe('llamacpp');
  });

  it('derives per-provider default models', () => {
    process.env.LM_PROVIDER = 'anthropic';
    expect(resolveLMConfig().model).toBe('claude-3-5-sonnet-latest');
    process.env.LM_PROVIDER = 'openai';
    expect(resolveLMConfig().model).toBe('gpt-4o-mini');
  });

  it('LM_PROFILE presets resolve providers', () => {
    process.env.LM_PROFILE = 'local-private';
    expect(resolveLMSettings().provider).toBe('llamacpp-embedded');
    process.env.LM_PROFILE = 'ollama';
    expect(resolveLMSettings().provider).toBe('openai-compatible');
  });

  it('cloud-quality profile picks the first provider with credentials', () => {
    process.env.LM_PROFILE = 'cloud-quality';
    expect(resolveLMSettings().provider).toBe('llamacpp-embedded'); // no credentials → local default
    process.env.ANTHROPIC_API_KEY = 'sk-test';
    const s = resolveLMSettings();
    expect(s.provider).toBe('anthropic');
    expect(s.apiKeyEnv).toBe('ANTHROPIC_API_KEY');
    delete process.env.ANTHROPIC_API_KEY;
    process.env.OPENAI_API_KEY = 'sk-test';
    expect(resolveLMSettings().provider).toBe('openai');
  });

  it('auto-detection picks cloud when credentials exist, else local', () => {
    configureLM({});
    expect(resolveLMSettings().provider).toBe('llamacpp-embedded');
    process.env.OPENAI_API_KEY = 'sk-test';
    expect(resolveLMSettings()).toMatchObject({
      provider: 'openai',
      apiKeyEnv: 'OPENAI_API_KEY',
    });
  });

  it('explicit LM_PROVIDER wins over profile and auto-detection', () => {
    process.env.LM_PROFILE = 'ollama';
    process.env.LM_PROVIDER = 'mock';
    expect(() => resolveLMSettings()).toThrow(/Invalid LM provider "mock"/);
  });

  it('routing override composes candidates with the offline failsafe ladder', () => {
    setRouting({ candidates: ['cloud:quality', 'cloud:fast'] });
    expect(getModelChain('openai', 'quality')).toEqual([
      'cloud:quality',
      'cloud:fast',
      'builtin:compact',
    ]);
    setRouting(null);
    expect(getModelChain('openai', 'quality')).toContain('cloud:quality');
  });

  it('offlineOnly restricts the chain to builtin models', () => {
    setRouting({ candidates: ['cloud:quality', 'builtin:quality'], offlineOnly: true });
    expect(getModelChain('openai', 'structured')).toEqual([
      'builtin:quality',
      'builtin:compact',
    ]);
    setRouting(null);
  });

  it('maxLatencyMs filters slow candidates', () => {
    setRouting({ candidates: ['builtin:quality', 'builtin:fast'], maxLatencyMs: 2000 });
    expect(getModelChain('openai', 'fast')).toEqual([
      'builtin:fast',
      'builtin:compact',
    ]);
    setRouting(null);
  });
});

describe('provider registry and task chains', () => {
  it('mock is rejected at settings resolution (ADR 0013)', () => {
    expect(() => resolveLMSettings({ provider: 'mock' })).toThrow(/Invalid LM provider "mock"/);
  });

  it('chains end in the builtin fallback — no mock rung (ADR 0013)', () => {
    const chain = getModelChain('anthropic', 'structured');
    expect(chain[0]).toBe('cloud:structured');
    expect(chain.at(-1)).toBe('builtin:compact');
  });

  it('transformers chain uses builtin models only', () => {
    for (const task of ['quality', 'fast', 'structured'] as const) {
      expect(getModelChain('transformers', task)).toEqual([`builtin:${task}`]);
    }
  });

  it('no-model failure names the fetch:model remedy', () => {
    const registry = {
      languageModel: () => {
        throw new Error('unregistered model');
      },
    };
    expect(() =>
      getModelForTask(registry as never, 'fast', { provider: 'transformers' })
    ).toThrow(/No model available for task: fast.*pnpm fetch:model/s);
  });

  it('resolveActiveProvider rejects the retired mock provider (ADR 0013)', async () => {
    process.env.LM_PROVIDER = 'mock';
    await expect(resolveActiveProvider()).rejects.toThrow(/Invalid LM provider "mock"/);
  });
});
