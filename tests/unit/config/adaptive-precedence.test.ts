import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { adaptiveDefaults, adaptiveSchema, resolveAdaptivePreset } from '@senars/config/adaptive';
import { SENARS_ENV_MAP } from '@senars/config/env';
import { loadConfig } from '@senars/config/loader';
import { parseFlags } from '@senars/util/cli';
import { parseCommonFlags } from '../../../packages/bin/src/lib/cli-utils';
import { resolveNarOverrides } from '../../../packages/bin/src/lib/lifecycle';
import { applyConfigField } from '../../../ui/src/server/config-schema';

describe('adaptive config layering (P6)', () => {
  it('defaults to capabilities off and validates preset overrides', () => {
    expect(adaptiveSchema.parse({})).toEqual(adaptiveDefaults);
    expect(resolveAdaptivePreset('conservative')).toMatchObject({
      enabled: false,
      components: { enabled: false },
      channels: { enabled: false },
    });
    expect(resolveAdaptivePreset('conservative', { enabled: true }).enabled).toBe(true);
    expect(() => adaptiveSchema.parse({ preset: 'invalid' })).toThrow();
    expect(() => adaptiveSchema.parse({ experience: { maxFastSteps: -1 } })).toThrow();
  });

  it('binds adaptive enabling and resilience to the one env map', () => {
    expect(SENARS_ENV_MAP).toMatchObject({
      SENARS_ADAPTIVE_ENABLED: 'adaptive.enabled',
      SENARS_ADAPTIVE_PRESET: 'adaptive.preset',
      SENARS_ADAPTIVE_WORKSPACE_ROOT: 'adaptive.workspaceRoot',
      SENARS_LM_BACKUP_MODEL: 'lm.backupModel',
      SENARS_LM_TOOL_CHOICE: 'lm.toolChoice',
    });
  });

  it('accepts validated UI config.set overrides and rejects invalid values', () => {
    expect(applyConfigField('adaptive.enabled', true)).toEqual({ adaptive: { enabled: true } });
    expect(applyConfigField('adaptive.preset', 'autonomous')).toEqual({
      adaptive: { preset: 'autonomous' },
    });
    expect(applyConfigField('adaptive.enabled', 'yes')).toBeNull();
    expect(applyConfigField('adaptive.memory.maxChars', 0)).toBeNull();
  });

  it('layers defaults, file, env, CLI and UI config.set with explicit precedence', async () => {
    const root = await mkdtemp(join(tmpdir(), 'senars-config-precedence-'));
    const prev = {
      SENARS_CONFIG: process.env.SENARS_CONFIG,
      SENARS_ADAPTIVE_ENABLED: process.env.SENARS_ADAPTIVE_ENABLED,
      SENARS_LM_TOOL_CHOICE: process.env.SENARS_LM_TOOL_CHOICE,
    };
    try {
      const cliFile = join(root, 'cli.json');
      const envFile = join(root, 'env.json');
      const base = {
        configVersion: '2.0',
        adaptive: { memory: { maxChars: 1500 } },
        inference: { maxDerivationDepth: 7 },
      };
      await writeFile(cliFile, JSON.stringify({ ...base, memory: { maxConcepts: 222 } }), 'utf8');
      await writeFile(envFile, JSON.stringify({ ...base, memory: { maxConcepts: 333 } }), 'utf8');
      process.env.SENARS_CONFIG = envFile;
      process.env.SENARS_ADAPTIVE_ENABLED = 'true';
      process.env.SENARS_LM_TOOL_CHOICE = 'required';

      expect(parseCommonFlags(parseFlags(['--config', cliFile])).configPath).toBe(cliFile);
      const loaded = await loadConfig(cliFile);
      expect(loaded.adaptive.memory.maxChars).toBe(1500);
      expect(loaded.memory.maxConcepts).toBe(222);
      expect(loaded.adaptive.enabled).toBe(true);
      expect(loaded.lm.toolChoice).toBe('required');

      expect(resolveNarOverrides(loaded, { maxConcepts: 444 })).toMatchObject({
        maxConcepts: 444,
        maxDerivationDepth: 7,
      });
      expect(resolveNarOverrides(loaded).maxConcepts).toBe(222);
      expect(applyConfigField('adaptive.enabled', false, loaded.adaptive, loaded.lm)).toEqual({
        adaptive: { enabled: false },
      });
    } finally {
      for (const [key, value] of Object.entries(prev)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
      await rm(root, { recursive: true, force: true });
    }
  });
});
