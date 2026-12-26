import { describe, expect, it } from 'vitest';
import { adaptiveDefaults, adaptiveSchema, resolveAdaptivePreset } from '@senars/config/adaptive';
import { SENARS_ENV_MAP } from '@senars/config/env';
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
});
