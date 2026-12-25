import { narCoreBounds } from '@senars/config';
import { adaptiveDefaults, adaptiveSchema, type AdaptiveConfig } from '@senars/config/adaptive';
import type { ConfigFieldType } from '@senars/core';
import { DEFAULT_CONFIG } from '@senars/types';
import { ADAPTIVE_CONFIG_FIELDS } from '../client/core/config-catalog';

type ConfigSchema = Record<string, ConfigFieldType>;

const DEFAULTS = { ...DEFAULT_CONFIG };

const SLIDER = (
  key: string,
  label: string,
  value: number,
  min: number,
  max: number,
  step: number,
  description: string
): ConfigFieldType => ({
  type: 'slider',
  label,
  value,
  min,
  max,
  step,
  description,
  category: 'nars',
  validation: { min, max },
});

const B = narCoreBounds;

const nestedValue = (obj: unknown, path: readonly string[]): unknown =>
  path.reduce<unknown>((acc, key) => (acc as Record<string, unknown> | undefined)?.[key], obj);

const adaptiveFieldType = (type: 'string' | 'number' | 'boolean' | 'enum'): ConfigFieldType['type'] =>
  type === 'boolean' ? 'toggle' : type === 'enum' ? 'dropdown' : type === 'number' ? 'slider' : 'text';

export function buildConfigSchema(
  overrides?: Partial<typeof DEFAULTS> & { adaptive?: AdaptiveConfig }
): ConfigSchema {
  const v = { ...DEFAULTS, ...overrides };
  const adaptive = adaptiveSchema.parse(overrides?.adaptive ?? adaptiveDefaults);
  const schema: ConfigSchema = {
    'nars.maxConcepts': SLIDER(
      'nars.maxConcepts',
      'Max Concepts',
      v.maxConcepts,
      B.maxConcepts.min,
      B.maxConcepts.max,
      B.maxConcepts.step,
      'Maximum number of concepts in working memory'
    ),
    'nars.activationDecayRate': SLIDER(
      'nars.activationDecayRate',
      'Decay Rate',
      v.activationDecayRate,
      B.activationDecayRate.min,
      B.activationDecayRate.max,
      B.activationDecayRate.step,
      'Priority decay rate per inference cycle'
    ),
    'nars.consolidationInterval': SLIDER(
      'nars.consolidationInterval',
      'Consolidation Interval',
      v.consolidationInterval,
      B.consolidationInterval.min,
      B.consolidationInterval.max,
      B.consolidationInterval.step,
      'Cycles between memory consolidation passes'
    ),
    'nars.cpuThrottleMs': SLIDER(
      'nars.cpuThrottleMs',
      'CPU Throttle (ms)',
      v.cpuThrottleMs,
      B.cpuThrottleMs.min,
      B.cpuThrottleMs.max,
      B.cpuThrottleMs.step,
      'Minimum ms to pause between cycle bursts'
    ),
    'nars.maxDerivationDepth': SLIDER(
      'nars.maxDerivationDepth',
      'Max Derivation Depth',
      v.maxDerivationDepth,
      B.maxDerivationDepth.min,
      B.maxDerivationDepth.max,
      B.maxDerivationDepth.step,
      'Maximum inference chain depth per derivation'
    ),
    'nars.maxDerivationsPerStep': SLIDER(
      'nars.maxDerivationsPerStep',
      'Max Derivations/Step',
      v.maxDerivationsPerStep,
      B.maxDerivationsPerStep.min,
      B.maxDerivationsPerStep.max,
      B.maxDerivationsPerStep.step,
      'Maximum derivations allowed per inference step'
    ),
  };
  for (const field of ADAPTIVE_CONFIG_FIELDS) {
    const path = field.id.slice('adaptive.'.length).split('.');
    schema[field.id] = {
      type: adaptiveFieldType(field.type),
      label: field.label,
      value: nestedValue(adaptive, path) ?? field.default,
      description: field.description,
      options: field.enumValues ? [...field.enumValues] : undefined,
      min: field.min,
      max: field.max,
      step: field.step,
      category: 'adaptive',
      validation: field.min !== undefined || field.max !== undefined
        ? { min: field.min, max: field.max }
        : undefined,
    };
  }
  return schema;
}

const KEY_TO_NAR_FIELD: Record<string, keyof typeof DEFAULTS> = {
  'nars.maxConcepts': 'maxConcepts',
  'nars.activationDecayRate': 'activationDecayRate',
  'nars.consolidationInterval': 'consolidationInterval',
  'nars.cpuThrottleMs': 'cpuThrottleMs',
  'nars.maxDerivationDepth': 'maxDerivationDepth',
  'nars.maxDerivationsPerStep': 'maxDerivationsPerStep',
};

export interface ConfigFieldUpdate extends Record<string, unknown> {
  readonly nar?: Partial<typeof DEFAULTS>;
  readonly adaptive?: Record<string, unknown>;
}

export function applyConfigField(
  key: string,
  value: unknown,
  current?: AdaptiveConfig
): ConfigFieldUpdate | null {
  const narField = KEY_TO_NAR_FIELD[key];
  if (narField) {
    const num = typeof value === 'number' ? value : Number(value);
    if (Number.isNaN(num)) return null;
    return { nar: { [narField]: num } };
  }
  const field = ADAPTIVE_CONFIG_FIELDS.find((f) => f.id === key);
  if (!field) return null;
  const path = key.slice('adaptive.'.length).split('.');
  const adaptive: Record<string, unknown> = {};
  let target = adaptive;
  for (let i = 0; i < path.length - 1; i++) {
    const segment = path[i];
    if (segment === undefined) return null;
    target[segment] = {};
    target = target[segment] as Record<string, unknown>;
  }
  const last = path.at(-1);
  if (!last) return null;
  target[last] = value;
  const candidate = { ...(current ?? adaptiveDefaults), ...adaptive };
  const parsed = adaptiveSchema.safeParse(candidate);
  if (!parsed.success) return null;
  return { adaptive };
}

export type ConfigCategory = NonNullable<ConfigFieldType['category']>;

export function resetConfigFields(category?: ConfigCategory): Partial<typeof DEFAULTS> {
  const schema = buildConfigSchema();
  const updates: Partial<typeof DEFAULTS> = {};
  for (const [key, field] of Object.entries(schema)) {
    if (category && field.category !== category) continue;
    const narField = KEY_TO_NAR_FIELD[key];
    if (narField) updates[narField] = DEFAULTS[narField];
  }
  return updates;
}
