// Types - single source of truth
export * from './types.js';

// Component - functions only (types from types.js)
export { createComponent, composeComponent, defineSpec } from './component.js';
export type { ComponentFactory, ComponentConfig } from './component.js';

// Capability - functions only (types from types.js)
export { createCapability, mergeCapabilities, getCapabilityConfig, getCapabilityApi, hasCapability } from './capability.js';
export type { CapabilityImpl, CapabilityConfigMap, CapabilityApiMap } from './capability.js';

// Other core modules
export * from './plugin.js';
export * from './context.js';
export * from './signal.js';
export * from './schema.js';
export * from './renderer.js';
export * from './preset.js';
export * from './ai.js';
export * from './registry.js';