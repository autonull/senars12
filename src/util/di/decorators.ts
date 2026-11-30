import type { InjectionToken } from './tokens.js';
import { Container } from './container.js';

/**
 * Module registration function type
 */
export interface ModuleRegistration {
  (container: Container): void | Promise<void>;
}

/**
 * Creates a module registration function from a setup function.
 * Usage:
 *   const myModule = createModule((container) => {
 *     container.registerSingleton(MyToken, { useClass: MyService });
 *   });
 */
export function createModule(setup: ModuleRegistration): ModuleRegistration {
  return setup;
}

/**
 * Composes multiple modules into one.
 */
export function composeModules(...modules: ModuleRegistration[]): ModuleRegistration {
  return async (container: Container) => {
    for (const module of modules) {
      await module(container);
    }
  };
}

/**
 * Auto-registers all classes from a module exports object.
 * Since we don't use reflect-metadata, this registers all classes
 * that have a 'registerInDI' static method.
 */
export function autoRegisterModule(
  container: Container,
  moduleExports: Record<string, any>,
  scope: 'singleton' | 'transient' = 'singleton'
): void {
  for (const [key, value] of Object.entries(moduleExports)) {
    if (typeof value === 'function' && value.registerInDI) {
      const tokenName = key;
      const token = { name: tokenName, __brand: undefined } as InjectionToken<any>;
      container.register(token, { useClass: value }, scope);
    }
  }
}