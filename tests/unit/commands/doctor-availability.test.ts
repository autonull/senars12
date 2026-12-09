import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { probeLMAvailability } from '@senars/bin/lib/diagnostics';
import { resolveLMSettings, type LMSettings } from '@senars/lm/index';

/** Doctor availability is probed per provider — never inferred from the
 * provider name (the old `provider !== 'mock'` claim reported available
 * with no model present). */
const ENV_KEYS = [
  'LM_PROVIDER',
  'LM_LLAMACPP_MODEL',
  'SENARS_DISABLE_MODEL_DISCOVERY',
  'ANTHROPIC_API_KEY',
  'OPENAI_API_KEY',
  'LM_API_KEY',
] as const;
const saved = new Map<string, string | undefined>();

afterEach(() => {
  for (const key of ENV_KEYS) {
    const value = saved.get(key);
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  saved.clear();
});

function setEnv(vars: Record<string, string | undefined>): void {
  for (const key of ENV_KEYS) {
    if (!saved.has(key)) saved.set(key, process.env[key]);
    const value = vars[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
}

describe('probeLMAvailability', () => {
  it('embedded without a resolvable model is unavailable', async () => {
    setEnv({
      LM_PROVIDER: 'llamacpp-embedded',
      LM_LLAMACPP_MODEL: undefined,
      SENARS_DISABLE_MODEL_DISCOVERY: '1',
    });
    expect(await probeLMAvailability(resolveLMSettings())).toBe(false);
  });

  it.skipIf(!existsSync(join(process.cwd(), '.models/Qwen3.5-0.8B-Q4_0.gguf')))(
    'embedded with an explicit existing GGUF is available',
    async () => {
      setEnv({
        LM_PROVIDER: 'llamacpp-embedded',
        LM_LLAMACPP_MODEL: join(process.cwd(), '.models/Qwen3.5-0.8B-Q4_0.gguf'),
        SENARS_DISABLE_MODEL_DISCOVERY: undefined,
      });
      expect(await probeLMAvailability(resolveLMSettings())).toBe(true);
    }
  );

  it('cloud provider without credentials is unavailable', async () => {
    setEnv({ ANTHROPIC_API_KEY: undefined, OPENAI_API_KEY: undefined, LM_API_KEY: undefined });
    const settings = { provider: 'anthropic', apiKeyEnv: 'ANTHROPIC_API_KEY' } as LMSettings;
    expect(await probeLMAvailability(settings)).toBe(false);
  });

  it('transformers availability follows configured model presence', async () => {
    expect(
      await probeLMAvailability({ provider: 'transformers', model: 'some/model' } as LMSettings)
    ).toBe(true);
    expect(await probeLMAvailability({ provider: 'transformers' } as LMSettings)).toBe(false);
  });
});
