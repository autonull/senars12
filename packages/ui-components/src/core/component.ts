import type { ZodSchema } from 'zod';
import type { Capability } from './capability.js';
import type { Plugin } from './plugin.js';
import type {
  AIHints,
  CapabilityImpls,
  CapabilitySet,
  Component as ComponentType,
  LifecycleContext,
  PluginSlots,
  RenderContext,
  Spec,
  TemplateResult,
} from './types.js';

export interface Component<TSpec extends Spec = Spec> {
  readonly name: string;
  readonly version: string;
  readonly spec: TSpec;
  readonly capabilities: CapabilitySet;
  readonly defaults: Partial<CapabilityImpls>;
  readonly plugins: PluginSlots;
  readonly ai: AIHints;
  render(ctx: RenderContext<TSpec>): TemplateResult | symbol;
  onMount?(ctx: LifecycleContext): void | Promise<void>;
  onUpdate?(ctx: LifecycleContext, prevSpec: TSpec): void | Promise<void>;
  onUnmount?(ctx: LifecycleContext): void | Promise<void>;
}

export type ComponentFactory<TSpec extends Spec = Spec> = (
  config: ComponentConfig<TSpec>
) => Component<TSpec>;

export interface ComponentConfig<TSpec extends Spec = Spec> {
  name: string;
  version: string;
  spec: TSpec;
  capabilities: CapabilitySet;
  defaults?: Partial<CapabilityImpls>;
  plugins?: PluginSlots;
  ai: AIHints;
  render(ctx: RenderContext<TSpec>): TemplateResult | symbol;
  onMount?(ctx: LifecycleContext): void | Promise<void>;
  onUpdate?(ctx: LifecycleContext, prevSpec: TSpec): void | Promise<void>;
  onUnmount?(ctx: LifecycleContext): void | Promise<void>;
}

export function createComponent<TSpec extends Spec>(
  config: ComponentConfig<TSpec>
): Component<TSpec> {
  return {
    name: config.name,
    version: config.version,
    spec: config.spec,
    capabilities: config.capabilities,
    defaults: config.defaults ?? {},
    plugins: config.plugins ?? {},
    ai: config.ai,
    render: config.render,
    onMount: config.onMount,
    onUpdate: config.onUpdate,
    onUnmount: config.onUnmount,
  };
}

export function composeComponent<TSpec extends Spec>(
  config: ComponentConfig<TSpec>
): Component<TSpec> {
  const mergedCapabilities = { ...config.capabilities };
  const mergedDefaults = { ...config.defaults };
  const mergedPlugins = { ...config.plugins };

  for (const [capName, capability] of Object.entries(config.capabilities)) {
    if (capability.dependencies) {
      for (const dep of capability.dependencies) {
        if (!mergedCapabilities[dep]) {
          throw new Error(`Component ${config.name}: capability '${capName}' requires '${dep}'`);
        }
      }
    }
  }

  return createComponent({
    ...config,
    capabilities: mergedCapabilities,
    defaults: mergedDefaults,
    plugins: mergedPlugins,
  });
}

export function defineSpec<TProps, TState, TEvents, TDerived extends DerivedFns>({
  props,
  state,
  events,
  derived,
}: {
  props: ZodSchema<TProps>;
  state: ZodSchema<TState>;
  events: ZodSchema<TEvents>;
  derived: TDerived;
}): Spec {
  return { props, state, events, derived };
}

export type DerivedFns = Record<string, (...args: unknown[]) => unknown>;
