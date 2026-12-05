import type { ZodSchema, ZodTypeAny } from 'zod';
import type { CapabilitySet } from './types.js';

export interface Capability<TCfg = unknown, TApi = unknown> {
  readonly name: string;
  readonly version: string;
  readonly configSchema: ZodSchema<TCfg>;
  readonly defaultConfig: TCfg;
  readonly api: TApi;
  readonly defaultImpl: CapabilityImpl<TCfg, TApi>;
  readonly dependencies: string[];
}

export type CapabilityImpl<TCfg, TApi> = (
  config: TCfg,
  emit: <K extends string>(event: K, payload: unknown) => void
) => TApi;

export interface CapabilityConfigMap {
  [key: string]: unknown;
}

export interface CapabilityApiMap {
  [key: string]: unknown;
}

export function createCapability<TCfg, TApi>(config: {
  name: string;
  version: string;
  configSchema: ZodSchema<TCfg>;
  defaultConfig: TCfg;
  api: TApi;
  defaultImpl: CapabilityImpl<TCfg, TApi>;
  dependencies?: string[];
}): Capability<TCfg, TApi> {
  return {
    name: config.name,
    version: config.version,
    configSchema: config.configSchema,
    defaultConfig: config.defaultConfig,
    api: config.api,
    defaultImpl: config.defaultImpl,
    dependencies: config.dependencies ?? [],
  };
}

export function mergeCapabilities<T extends CapabilitySet>(
  base: T,
  overrides: Partial<T>
): T {
  const result = { ...base } as T;
  for (const [key, override] of Object.entries(overrides)) {
    if (override && result[key]) {
      const baseCap = result[key];
      const overrideCap = override;
      (result as Record<string, Capability>)[key] = {
        ...baseCap,
        ...overrideCap,
        configSchema: overrideCap.configSchema ?? baseCap.configSchema,
        defaultConfig: { ...baseCap.defaultConfig, ...overrideCap.defaultConfig } as TCfg,
        api: { ...baseCap.api, ...overrideCap.api } as TApi,
        defaultImpl: overrideCap.defaultImpl ?? baseCap.defaultImpl,
        dependencies: [...new Set([...baseCap.dependencies, ...(overrideCap.dependencies ?? [])])],
      } as Capability;
    } else if (override) {
      (result as Record<string, Capability>)[key] = override;
    }
  }
  return result;
}

type TCfg = unknown;
type TApi = unknown;

export function getCapabilityConfig<T extends CapabilitySet, K extends keyof T>(
  capabilities: T,
  name: K
): T[K]['defaultConfig'] {
  return capabilities[name]?.defaultConfig as T[K]['defaultConfig'];
}

export function getCapabilityApi<T extends CapabilitySet, K extends keyof T>(
  capabilities: T,
  name: K
): T[K]['api'] {
  return capabilities[name]?.api as T[K]['api'];
}

export function hasCapability<T extends CapabilitySet>(
  capabilities: T,
  name: string
): capabilities is T & Record<string, Capability> {
  return name in capabilities;
}