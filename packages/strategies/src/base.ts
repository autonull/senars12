/**
 * Unified Strategy Base
 *
 * All strategy implementations share a common base with metadata.
 * Configurable strategies accept a config object at construction.
 */

import type { ComponentMetadata, WithMetadata } from './types';

/** Common base for all strategies — provides metadata and consistent naming. */
export abstract class Strategy implements WithMetadata {
  readonly metadata: ComponentMetadata;

  constructor(name: string, description: string, version?: string) {
    this.metadata = { name, description, version };
  }

  get name(): string {
    return this.metadata.name;
  }
}

/**
 * A strategy that can be configured at construction time.
 * Use for strategies that accept configuration options.
 */
export abstract class ConfigurableStrategy<Config> extends Strategy {
  readonly config: Readonly<Config>;

  constructor(name: string, description: string, config: Config, version?: string) {
    super(name, description, version);
    this.config = config;
  }
}

/**
 * Creates a stateless strategy instance (no config, no instance state).
 * These are safe to singleton — same instance returned on every resolution.
 */
export const fixed = <T extends Strategy>(factory: () => T): (() => T) => factory;

/**
 * Creates a stateful strategy factory (holds state across calls).
 * Returns a new instance on each call — NOT singletoned.
 */
export const stateful = <T extends Strategy>(factory: () => T): (() => T) => factory;