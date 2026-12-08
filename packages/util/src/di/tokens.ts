/**
 * Type-safe injection token.
 * Usage: const MyService = createToken<IMyService>('MyService');
 */
export interface InjectionToken<T> {
  name: string;
  __brand: T;
}

/**
 * Creates a type-safe injection token.
 */
export function createToken<T>(name: string): InjectionToken<T> {
  return { name, __brand: undefined as unknown as T };
}

/**
 * Well-known tokens for core services
 * These use `any` for the type brand since the actual types
 * are defined in their respective packages.
 */
export const Tokens = {
  Logger: createToken<any>('Logger'),
  EventBus: createToken<any>('EventBus'),
  Config: createToken<any>('Config'),
  Clock: createToken<any>('Clock'),
  RNG: createToken<any>('RNG'),
  IDGenerator: createToken<any>('IDGenerator'),
} as const;
