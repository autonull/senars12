import type { ZodSchema } from 'zod';
import { z } from 'zod';
import type { Capability } from './capability.js';
import type { Plugin } from './plugin.js';
import type { AIHints, CapabilitySet, Component, ContextMap } from './types.js';

export interface PresetConfig {
  readonly name: string;
  readonly description: string;
  readonly version: string;
  readonly capabilities?: Record<string, CapabilityConfig>;
  readonly components: Record<string, PresetComponentConfig>;
  readonly plugins: string[];
}

export interface CapabilityConfig {
  [key: string]: unknown;
}

export interface PresetComponentConfig {
  readonly component: string;
  readonly capabilities?: Record<string, CapabilityConfig>;
  readonly props?: Record<string, unknown>;
  readonly children?: Record<string, PresetComponentConfig>;
}

export interface PresetRendererConfig {
  readonly preset: PresetConfig;
  readonly registry: PresetRegistry;
  readonly context: ContextMap;
}

export interface PresetRegistry {
  readonly components: Map<string, Component>;
  readonly capabilities: Map<string, Capability>;
  readonly plugins: Map<string, Plugin>;
  getComponent(name: string): Component | undefined;
  getCapability(name: string): Capability | undefined;
  getPlugin(name: string): Plugin | undefined;
}

export interface HydratedComponent {
  readonly component: Component;
  readonly config: PresetComponentConfig;
  readonly resolvedCapabilities: CapabilitySet;
  readonly resolvedProps: Record<string, unknown>;
  readonly children: HydratedComponent[];
}

export function createPreset(config: PresetConfig): PresetConfig {
  return config;
}

export function mergePresets(base: PresetConfig, override: Partial<PresetConfig>): PresetConfig {
  return {
    name: override.name ?? base.name,
    description: override.description ?? base.description,
    version: override.version ?? base.version,
    capabilities: { ...base.capabilities, ...override.capabilities },
    components: { ...base.components, ...override.components },
    plugins: [...new Set([...base.plugins, ...(override.plugins ?? [])])],
  };
}

export function validatePreset(preset: PresetConfig, registry: PresetRegistry): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  for (const [compName, compConfig] of Object.entries(preset.components)) {
    if (!registry.getComponent(compConfig.component)) {
      errors.push(
        `Component '${compConfig.component}' referenced in '${compName}' not found in registry`
      );
    }
  }

  for (const pluginName of preset.plugins) {
    if (!registry.getPlugin(pluginName)) {
      warnings.push(`Plugin '${pluginName}' not found in registry`);
    }
  }

  for (const [capName, capConfig] of Object.entries(preset.capabilities ?? {})) {
    if (!registry.getCapability(capName)) {
      warnings.push(`Capability '${capName}' configured but not in registry`);
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

export interface ValidationResult {
  readonly valid: boolean;
  readonly errors: string[];
  readonly warnings: string[];
}

export class PresetRenderer {
  private registry: PresetRegistry;
  private context: ContextMap;

  constructor(config: PresetRendererConfig) {
    this.registry = config.registry;
    this.context = config.context;
  }

  hydrate(preset: PresetConfig): HydratedComponent[] {
    return Object.entries(preset.components).map(([name, config]) =>
      this.hydrateComponent(name, config, preset.capabilities)
    );
  }

  private hydrateComponent(
    name: string,
    config: PresetComponentConfig,
    presetCapabilities: Partial<Record<string, CapabilityConfig>> = {}
  ): HydratedComponent {
    const component = this.registry.getComponent(config.component);
    if (!component) {
      throw new Error(`Component '${config.component}' not found`);
    }

    const resolvedCapabilities = this.resolveCapabilities(
      component.capabilities,
      config.capabilities ?? {},
      presetCapabilities
    );

    const resolvedProps = {
      ...component.defaults,
      ...config.props,
    };

    const children = config.children
      ? Object.entries(config.children).map(([childName, childConfig]) =>
          this.hydrateComponent(childName, childConfig, presetCapabilities)
        )
      : [];

    return {
      component,
      config,
      resolvedCapabilities,
      resolvedProps,
      children,
    };
  }

  private resolveCapabilities(
    baseCapabilities: CapabilitySet,
    componentOverrides: Partial<Record<string, CapabilityConfig>>,
    presetOverrides: Partial<Record<string, CapabilityConfig>>
  ): CapabilitySet {
    const result: CapabilitySet = {};

    for (const [capName, capability] of Object.entries(baseCapabilities)) {
      const presetConfig = presetOverrides[capName] ?? {};
      const componentConfig = componentOverrides[capName] ?? {};
      const mergedConfig = { ...capability.defaultConfig, ...presetConfig, ...componentConfig };

      result[capName] = {
        ...capability,
        defaultConfig: mergedConfig,
      } as Capability;
    }

    return result;
  }

  render(root: HTMLElement, preset: PresetConfig): void {
    const hydrated = this.hydrate(preset);
    for (const component of hydrated) {
      this.renderComponent(root, component);
    }
  }

  private renderComponent(parent: HTMLElement, hydrated: HydratedComponent): HTMLElement {
    const element = document.createElement('div');
    element.dataset.component = hydrated.component.name;
    element.dataset.presetComponent = hydrated.config.component;

    for (const child of hydrated.children) {
      const childElement = this.renderComponent(element, child);
      element.appendChild(childElement);
    }

    parent.appendChild(element);
    return element;
  }

  serialize(preset: PresetConfig): string {
    return JSON.stringify(preset, null, 2);
  }

  static deserialize(json: string): PresetConfig {
    return JSON.parse(json);
  }
}

export function createPresetSchema(): ZodSchema<PresetConfig> {
  return z.object({
    name: z.string(),
    description: z.string(),
    version: z.string(),
    capabilities: z.record(z.string(), z.record(z.string(), z.unknown())).optional(),
    components: z.record(
      z.string(),
      z.object({
        component: z.string(),
        capabilities: z.record(z.string(), z.record(z.string(), z.unknown())).optional(),
        props: z.record(z.string(), z.unknown()).optional(),
        children: z
          .record(
            z.string(),
            z.lazy(() => createPresetComponentSchema())
          )
          .optional(),
      })
    ) as ZodSchema<Record<string, PresetComponentConfig>>,
    plugins: z.array(z.string()).default([]),
  });
}

function createPresetComponentSchema(): ZodSchema<PresetComponentConfig> {
  return z.object({
    component: z.string(),
    capabilities: z.record(z.string(), z.record(z.string(), z.unknown())).optional(),
    props: z.record(z.string(), z.unknown()).optional(),
    children: z
      .record(
        z.string(),
        z.lazy(() => createPresetComponentSchema())
      )
      .optional(),
  }) as ZodSchema<PresetComponentConfig>;
}
export interface PresetGalleryQuery {
  readonly text?: string;
  readonly capability?: string;
  readonly component?: string;
}

export interface PresetSummary {
  readonly name: string;
  readonly description: string;
  readonly version: string;
  readonly components: number;
  readonly capabilities: string[];
}

const clonePreset = (preset: PresetConfig): PresetConfig => structuredClone(preset);

export class PresetGallery {
  private readonly presets = new Map<string, PresetConfig>();

  constructor(presets: PresetConfig[] = []) {
    for (const preset of presets) this.add(preset);
  }

  add(preset: PresetConfig): void {
    this.presets.set(preset.name, preset);
  }

  remove(name: string): boolean {
    return this.presets.delete(name);
  }

  get(name: string): PresetConfig | undefined {
    return this.presets.get(name);
  }

  list(query: PresetGalleryQuery = {}): PresetSummary[] {
    const text = query.text?.toLowerCase();
    return [...this.presets.values()]
      .filter((preset) => {
        if (text && !`${preset.name} ${preset.description}`.toLowerCase().includes(text))
          return false;
        if (query.capability && !Object.hasOwn(preset.capabilities ?? {}, query.capability))
          return false;
        if (
          query.component &&
          !Object.values(preset.components).some((config) => config.component === query.component)
        ) {
          return false;
        }
        return true;
      })
      .map((preset) => ({
        name: preset.name,
        description: preset.description,
        version: preset.version,
        components: Object.keys(preset.components).length,
        capabilities: Object.keys(preset.capabilities ?? {}),
      }));
  }

  preview(name: string, renderer: PresetRenderer): HydratedComponent[] | undefined {
    const preset = this.presets.get(name);
    return preset ? renderer.hydrate(preset) : undefined;
  }

  render(name: string, renderer: PresetRenderer, root: HTMLElement): boolean {
    const preset = this.presets.get(name);
    if (!preset) return false;
    renderer.render(root, preset);
    return true;
  }
}

export class LivePresetEditor {
  private history: PresetConfig[];
  private index = 0;
  private readonly listeners = new Set<(preset: PresetConfig) => void>();

  constructor(preset: PresetConfig) {
    this.history = [clonePreset(preset)];
  }

  get current(): PresetConfig {
    return this.history[this.index] as PresetConfig;
  }

  get canUndo(): boolean {
    return this.index > 0;
  }

  get canRedo(): boolean {
    return this.index < this.history.length - 1;
  }

  subscribe(listener: (preset: PresetConfig) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  update(partial: Partial<PresetConfig>): void {
    this.commit(mergePresets(this.current, partial));
  }

  updateComponent(name: string, config: PresetComponentConfig): void {
    this.commit({
      ...this.current,
      components: { ...this.current.components, [name]: config },
    });
  }

  setCapability(name: string, config: CapabilityConfig): void {
    this.commit({
      ...this.current,
      capabilities: { ...this.current.capabilities, [name]: config },
    });
  }

  undo(): void {
    if (!this.canUndo) return;
    this.index -= 1;
    this.emit();
  }

  redo(): void {
    if (!this.canRedo) return;
    this.index += 1;
    this.emit();
  }

  toJSON(): string {
    return JSON.stringify(this.current, null, 2);
  }

  static fromJSON(json: string): LivePresetEditor {
    return new LivePresetEditor(JSON.parse(json) as PresetConfig);
  }

  private commit(next: PresetConfig): void {
    this.history = this.history.slice(0, this.index + 1);
    this.history.push(clonePreset(next));
    this.index = this.history.length - 1;
    this.emit();
  }

  private emit(): void {
    for (const listener of this.listeners) listener(this.current);
  }
}
