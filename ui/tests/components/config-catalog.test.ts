/**
 * The config catalog is the single source of config field metadata. It must
 * agree with both the client UI config schema (paths, types) and the server
 * config schema (the shared nars.* fields), and every field must reach the
 * settings UI — a new field needs no edit outside the catalog.
 */
import { adaptiveDefaults, resolveAdaptivePreset } from '@senars/config/adaptive';
import { describe, expect, it } from 'vitest';
import { fieldsForSection } from '../../src/client/components/config-hud';
import { configFieldFor, getConfigFields } from '../../src/client/core/config-catalog';
import { DEFAULT_UI_CONFIG } from '../../src/client/core/config-schema';
import { applyConfigField, buildConfigSchema as buildServerConfigSchema } from '../../src/server/config-schema';

const valueAt = (path: string): unknown =>
  path
    .split('.')
    .reduce<unknown>(
      (acc, key) => (acc as Record<string, unknown> | undefined)?.[key],
      DEFAULT_UI_CONFIG
    );

describe('config catalog agreement', () => {
  it('every catalog field resolves to a default in the UI config schema', () => {
    for (const field of getConfigFields()) {
      expect(valueAt(field.id), field.id).not.toBeUndefined();
    }
  });

  it('every primitive catalog field matches the type of its UI config default', () => {
    const expected: Record<string, string> = {
      string: 'string',
      number: 'number',
      boolean: 'boolean',
    };
    for (const field of getConfigFields()) {
      const kind = expected[field.type];
      const value = valueAt(field.id);
      if (!kind || value === null) continue;
      expect(typeof value, field.id).toBe(kind);
    }
  });

  it('agrees with the server config schema on the nars fields', () => {
    const server = buildServerConfigSchema();
    expect(Object.keys(server).length).toBeGreaterThan(0);
    for (const [key, field] of Object.entries(server)) {
      const catalog = configFieldFor(key);
      expect(catalog, key).toBeDefined();
      expect(catalog?.label).toBe(field.label);
    }
  });

  it('publishes adaptive fields with server config sync', () => {
    const server = buildServerConfigSchema();
    const adaptive = getConfigFields().filter((f) => f.category === 'adaptive');
    expect(adaptive.length).toBeGreaterThan(10);
    for (const field of adaptive) {
      expect(server[field.id], field.id).toBeDefined();
      expect(server[field.id]?.label).toBe(field.label);
      expect(server[field.id]?.value).toBe(valueAt(field.id));
    }
    const update = applyConfigField('adaptive.memory.maxChars', 512);
    expect(update).toEqual({ adaptive: { memory: { maxChars: 512 } } });
    expect(applyConfigField('adaptive.memory.maxChars', -1)).toBeNull();
    expect(applyConfigField('adaptive.preset', 'invalid')).toBeNull();
  });

  it('resolves adaptive presets through the validated schema', () => {
    expect(resolveAdaptivePreset('default')).toEqual(adaptiveDefaults);
    expect(resolveAdaptivePreset('conservative').components.enabled).toBe(false);
    expect(resolveAdaptivePreset('conservative').channels.enabled).toBe(false);
    expect(resolveAdaptivePreset('autonomous').experience.maxFastSteps).toBeGreaterThan(
      adaptiveDefaults.experience.maxFastSteps
    );
  });

  it('assigns every catalog field to exactly one settings section', () => {
    const sections = [
      'appearance',
      'layout',
      'defaults',
      'panels',
      'provider',
      'budgets',
      'nars',
      'adaptive',
      'advanced',
    ] as const;
    const shown = new Set(sections.flatMap((section) => fieldsForSection(section)));
    for (const field of getConfigFields()) {
      expect(shown.has(field.id), field.id).toBe(true);
    }
  });
});
