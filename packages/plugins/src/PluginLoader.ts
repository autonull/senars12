import { SenarsError } from '@senars/errors';
import { errMsg } from '@senars/util/error';
import type { Agent } from '@senars/agent/Agent';
import type { Engine, EngineId } from '@senars/engine/Engine';
import type { ToolSpec } from '@senars/motor/ToolRegistry';
import type { LensSpec } from '@senars/protocol/lens-schema';
import type { CognitiveEvent } from '@senars/schemas/index';
import type { SenarsPlugin, TransportFactory } from './Plugin';

/** Minimal surface of a connection manager that accepts plugin transports. */
export interface TransportRegistry {
  registerFactory(factory: TransportFactory): void;
}

export class PluginLoadError extends SenarsError {
  constructor(
    public readonly pluginId: string,
    cause: unknown
  ) {
    super(
      `Failed to load plugin "${pluginId}": ${errMsg(cause)}`,
      'PLUGIN_LOAD_ERROR',
      {
        pluginId,
      },
      { cause: cause instanceof Error ? cause : undefined }
    );
    this.name = 'PluginLoadError';
  }
}

interface LoadedPlugin {
  plugin: SenarsPlugin;
  deactivate: () => void;
}

/**
 * Discovers and activates plugins, giving each a view of the whole mind.
 * The agent is a platform, not a product: every organ can arrive via plugin.
 */
export class PluginLoader {
  readonly #agent: Agent;
  readonly #loaded = new Map<string, LoadedPlugin>();
  readonly #lenses = new Map<string, LensSpec>();
  readonly #transports = new Map<string, TransportFactory>();

  constructor(agent: Agent) {
    this.#agent = agent;
  }

  get lenses(): LensSpec[] {
    return [...this.#lenses.values()];
  }

  get transports(): TransportFactory[] {
    return [...this.#transports.values()];
  }

  /** Registers all plugin-provided transports into a connection manager. */
  applyTransports(registry: TransportRegistry): void {
    for (const factory of this.#transports.values()) registry.registerFactory(factory);
  }

  async load(plugins: SenarsPlugin[]): Promise<void> {
    for (const plugin of plugins) {
      try {
        this.activate(plugin);
      } catch (e) {
        throw new PluginLoadError(plugin.id, e);
      }
    }
  }

  /**
   * Discovers plugins from module specifiers and activates them.
   * Each specifier must resolve to a module exporting a `SenarsPlugin`
   * (as default or named `plugin`).
   */
  async discover(specifiers: string[]): Promise<void> {
    const plugins: SenarsPlugin[] = [];
    for (const spec of specifiers) {
      try {
        const mod = (await import(spec)) as Record<string, unknown>;
        const candidate = (mod.plugin ?? mod.default) as SenarsPlugin | undefined;
        if (!candidate?.id) {
          throw new SenarsError(
            `module "${spec}" does not export a SenarsPlugin`,
            'OPERATION_ERROR'
          );
        }
        plugins.push(candidate);
      } catch (e) {
        throw new PluginLoadError(spec, e);
      }
    }
    await this.load(plugins);
  }

  /**
   * Discovers plugin specifiers declared under `senars.plugins` in a
   * package.json (absolute path) and activates each.
   */
  async discoverFromManifest(manifestPath: string): Promise<void> {
    const fs = await import('node:fs');
    if (!fs.existsSync(manifestPath)) return;
    const raw = fs.readFileSync(manifestPath, 'utf8');
    const manifest = JSON.parse(raw) as { senars?: { plugins?: string[] } };
    const specifiers = manifest.senars?.plugins ?? [];
    await this.discover(specifiers);
  }

  activate(plugin: SenarsPlugin): void {
    if (this.#loaded.has(plugin.id)) return;
    const off = plugin.activate(this.#context());
    this.#loaded.set(plugin.id, {
      plugin,
      deactivate: off ?? (() => {}),
    });
  }

  unload(id: string): void {
    const entry = this.#loaded.get(id);
    if (!entry) return;
    try {
      entry.plugin.deactivate();
    } catch {
      /* ignore */
    }
    try {
      entry.deactivate();
    } catch {
      /* ignore */
    }
    this.#loaded.delete(id);
  }

  unloadAll(): void {
    for (const id of [...this.#loaded.keys()]) this.unload(id);
  }

  #context() {
    const agent = this.#agent;
    const self = this;
    return {
      agent,
      registerEngine(id: EngineId, engine: Engine) {
        agent.registerEngine(id, engine);
      },
      registerTool(spec: ToolSpec) {
        agent.motor.register(spec);
      },
      registerLens(spec: LensSpec) {
        self.#lenses.set(spec.id, spec);
      },
      registerTransport(factory: TransportFactory) {
        self.#transports.set(factory.id, factory);
      },
      addMemoryTier(name: string, impl: unknown) {
        agent.memory.addTier(name, impl);
      },
      onCognitive(handler: (e: CognitiveEvent) => void) {
        agent.on('*', handler);
        return () => agent.off('*', handler);
      },
    } satisfies import('./Plugin').PluginContext;
  }
}
