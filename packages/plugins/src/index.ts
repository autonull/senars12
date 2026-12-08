import type { Connection, ConnectionConfig, ConnectionDeps } from '@senars/agent/Transport';
import type { ToolSpec } from '@senars/motor/ToolRegistry';
import type { LensSpec } from '@senars/protocol/lens-schema';
import { builtinLensSpecs } from '@senars/protocol/lens-schema';
import type { SenarsPlugin, TransportFactory } from './Plugin';

/** Wraps a connection constructor into a `TransportFactory` plugin organ. */
export function createTransportPlugin(opts: {
  id: string;
  type: string;
  name: string;
  version?: string;
  ctor: new (config: ConnectionConfig, deps: ConnectionDeps) => Connection;
}): SenarsPlugin {
  const factory: TransportFactory = {
    id: opts.id,
    type: opts.type,
    create: (config, deps) => new opts.ctor(config, deps),
  };
  return {
    id: opts.id,
    name: opts.name,
    version: opts.version ?? '1.0.0',
    activate(ctx) {
      ctx.registerTransport(factory);
    },
    deactivate() {},
  };
}

/** Builds a lens plugin from a `LensSpec`. */
export function createLensPlugin(spec: LensSpec): SenarsPlugin {
  return {
    id: `lens:${spec.id}`,
    name: `Lens · ${spec.label}`,
    version: '1.0.0',
    activate(ctx) {
      ctx.registerLens(spec);
    },
    deactivate() {},
  };
}

/** Builds a tool plugin from a `ToolSpec`. */
export function createToolPlugin(spec: ToolSpec): SenarsPlugin {
  return {
    id: `tool:${spec.name}`,
    name: `Tool · ${spec.name}`,
    version: '1.0.0',
    activate(ctx) {
      ctx.registerTool(spec);
    },
    deactivate() {},
  };
}

/** All built-in lens plugins shipped with the system. */
export function builtinLensPlugins(): SenarsPlugin[] {
  return builtinLensSpecs().map(createLensPlugin);
}

export { PluginLoader, type TransportRegistry } from './PluginLoader';
