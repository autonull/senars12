import type { Capability, CapabilitySet, ContextMap } from './types.js';

export interface PluginContext {
  readonly registry: PluginRegistry;
  readonly context: ContextMap;
}

export interface PluginRegistry {
  register(plugin: Plugin): void;
  unregister(pluginId: string): void;
  get(pluginId: string): Plugin | undefined;
  getAll(): Plugin[];
}

export interface Plugin<TCaps extends CapabilitySet = CapabilitySet> {
  readonly id: string;
  readonly version: string;
  readonly capabilities: Partial<TCaps>;
  readonly provides: Record<string, unknown>;
  readonly requires: Record<string, unknown>;
  onLoad?(ctx: PluginContext): void | Promise<void>;
  onUnload?(ctx: PluginContext): void | Promise<void>;
  onCapabilityInit?(capability: Capability, config: unknown): unknown;
  onCapabilityDestroy?(capability: Capability): void;
}

export function createPlugin<TCaps extends CapabilitySet = CapabilitySet>(config: {
  id: string;
  version: string;
  capabilities?: Partial<TCaps>;
  provides?: Record<string, unknown>;
  requires?: Record<string, unknown>;
  onLoad?(ctx: PluginContext): void | Promise<void>;
  onUnload?(ctx: PluginContext): void | Promise<void>;
  onCapabilityInit?(capability: Capability, config: unknown): unknown;
  onCapabilityDestroy?(capability: Capability): void;
}): Plugin<TCaps> {
  return {
    id: config.id,
    version: config.version,
    capabilities: config.capabilities ?? {},
    provides: config.provides ?? {},
    requires: config.requires ?? {},
    onLoad: config.onLoad,
    onUnload: config.onUnload,
    onCapabilityInit: config.onCapabilityInit,
    onCapabilityDestroy: config.onCapabilityDestroy,
  };
}

export class PluginManager {
  private plugins = new Map<string, Plugin>();
  private context: ContextMap;
  private loadOrder: string[] = [];

  constructor(context: ContextMap) {
    this.context = context;
  }

  register(plugin: Plugin): void {
    if (this.plugins.has(plugin.id)) {
      throw new Error(`Plugin ${plugin.id} already registered`);
    }
    this.validateDependencies(plugin);
    this.plugins.set(plugin.id, plugin);
    this.loadOrder.push(plugin.id);
  }

  unregister(pluginId: string): void {
    const plugin = this.plugins.get(pluginId);
    if (!plugin) return;
    if (plugin.onUnload) {
      plugin.onUnload({ registry: this, context: this.context });
    }
    this.plugins.delete(pluginId);
    this.loadOrder = this.loadOrder.filter((id) => id !== pluginId);
  }

  get(pluginId: string): Plugin | undefined {
    return this.plugins.get(pluginId);
  }

  getAll(): Plugin[] {
    return this.loadOrder.map((id) => this.plugins.get(id)!).filter(Boolean);
  }

  async loadAll(): Promise<void> {
    for (const plugin of this.getAll()) {
      if (plugin.onLoad) {
        await plugin.onLoad({ registry: this, context: this.context });
      }
    }
  }

  async unloadAll(): Promise<void> {
    for (const plugin of [...this.getAll()].reverse()) {
      if (plugin.onUnload) {
        await plugin.onUnload({ registry: this, context: this.context });
      }
    }
  }

  applyToCapabilities<TCaps extends CapabilitySet>(capabilities: TCaps): TCaps {
    const result = { ...capabilities };
    for (const plugin of this.getAll()) {
      for (const [capName, capOverride] of Object.entries(plugin.capabilities)) {
        if (result[capName] && capOverride) {
          const baseCap = result[capName] as Capability;
          const overrideCap = capOverride as Capability;
          (result as Record<string, Capability>)[capName] = {
            name: overrideCap.name ?? baseCap.name,
            version: overrideCap.version ?? baseCap.version,
            configSchema: overrideCap.configSchema ?? baseCap.configSchema,
            defaultConfig: {
              ...(baseCap.defaultConfig as Record<string, unknown>),
              ...(overrideCap.defaultConfig as Record<string, unknown>),
            },
            api: {
              ...(baseCap.api as Record<string, unknown>),
              ...(overrideCap.api as Record<string, unknown>),
            },
            defaultImpl: overrideCap.defaultImpl ?? baseCap.defaultImpl,
            dependencies: [
              ...new Set([...baseCap.dependencies, ...(overrideCap.dependencies ?? [])]),
            ],
          } as Capability;
        } else if (capOverride) {
          (result as Record<string, Capability>)[capName] = capOverride as Capability;
        }
      }
    }
    return result;
  }

  private validateDependencies(plugin: Plugin): void {
    for (const [key] of Object.entries(plugin.requires)) {
      if (!(key in this.context)) {
        console.warn(`Plugin ${plugin.id} requires context '${key}' which is not available`);
      }
    }
  }
}
