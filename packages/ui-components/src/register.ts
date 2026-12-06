import * as capabilities from './capabilities/index.js';
import * as components from './components/index.js';
import { type ComponentRegistry, registry } from './core/registry.js';
import * as presets from './presets/index.js';

type AnyRecord = Record<string, unknown>;

const isCapability = (value: unknown): value is import('./core/capability.js').Capability =>
  typeof value === 'object' &&
  value !== null &&
  'configSchema' in value &&
  'defaultImpl' in value &&
  'defaultConfig' in value;

const isComponent = (value: unknown): value is import('./core/types.js').Component =>
  typeof value === 'object' &&
  value !== null &&
  'name' in value &&
  'spec' in value &&
  'capabilities' in value &&
  'ai' in value &&
  'render' in value;

const isPreset = (value: unknown): value is import('./core/preset.js').PresetConfig =>
  typeof value === 'object' &&
  value !== null &&
  'name' in value &&
  'description' in value &&
  'version' in value &&
  'components' in value;

export function registerBuiltins(target: ComponentRegistry = registry): ComponentRegistry {
  for (const value of Object.values(capabilities as AnyRecord)) {
    if (!isCapability(value)) continue;
    if (!target.getCapability(value.name)) target.registerCapability(value);
  }

  for (const value of Object.values(components as AnyRecord)) {
    if (!isComponent(value)) continue;
    if (!target.getComponent(value.name)) target.registerComponent(value);
  }

  for (const value of Object.values(presets as AnyRecord)) {
    if (!isPreset(value)) continue;
    if (!target.getPreset(value.name)) target.registerPreset(value);
  }

  return target;
}
