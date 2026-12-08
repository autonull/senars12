import type { Agent } from '@senars/agent/Agent';
import type { Connection, ConnectionConfig, ConnectionDeps } from '@senars/agent/Transport';
import type { Engine, EngineId } from '@senars/engine/Engine';
import type { ToolSpec } from '@senars/motor/ToolRegistry';
import type { LensSpec } from '@senars/protocol/lens-schema';
import type { CognitiveEvent } from '@senars/schemas/index';

/** A plugin-provided transport: a named factory that builds a connection. */
export interface TransportFactory {
  readonly id: string;
  readonly type: string;

  create(config: ConnectionConfig, deps: ConnectionDeps): Connection;
}

/**
 * The whole mind, exposed to symbiotic extensions. A plugin receives one
 * context and extends engines, tools, lenses, transports, or memory tiers.
 */
export interface PluginContext {
  readonly agent: Agent;

  registerEngine(id: EngineId, engine: Engine): void;

  registerTool(spec: ToolSpec): void;

  registerLens(spec: LensSpec): void;

  registerTransport(factory: TransportFactory): void;

  addMemoryTier(name: string, impl: unknown): void;

  onCognitive(handler: (e: CognitiveEvent) => void): () => void;
}

export interface SenarsPlugin {
  readonly id: string;
  readonly name: string;
  readonly version: string;

  activate(ctx: PluginContext): void;

  deactivate(): void;
}
