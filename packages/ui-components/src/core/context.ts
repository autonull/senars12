import type { ContextMap } from './types.js';

const contextStore = new Map<keyof ContextMap | string, unknown>();

export function provide<K extends keyof ContextMap>(key: K, value: ContextMap[K]): void {
  contextStore.set(key, value);
}

export function inject<K extends keyof ContextMap>(key: K): ContextMap[K] | undefined {
  return contextStore.get(key) as ContextMap[K] | undefined;
}

export function consume<K extends keyof ContextMap>(key: K): ContextMap[K] {
  const value = contextStore.get(key);
  if (value === undefined) {
    throw new Error(
      `Context '${String(key)}' not provided. Ensure it's provided before consumption.`
    );
  }
  return value as ContextMap[K];
}

export function hasContext<K extends keyof ContextMap>(key: K): boolean {
  return contextStore.has(key);
}

export function removeContext<K extends keyof ContextMap>(key: K): boolean {
  return contextStore.delete(key);
}

export function clearContext(): void {
  contextStore.clear();
}

export function getContextKeys(): string[] {
  return Array.from(contextStore.keys()) as string[];
}

export function createContextScope(): ContextScope {
  const parentSnapshot = new Map(contextStore);
  return {
    provide<K extends keyof ContextMap>(key: K, value: ContextMap[K]): void {
      contextStore.set(key, value);
    },
    inject<K extends keyof ContextMap>(key: K): ContextMap[K] | undefined {
      return contextStore.get(key) as ContextMap[K] | undefined;
    },
    consume<K extends keyof ContextMap>(key: K): ContextMap[K] {
      return consume(key);
    },
    restore(): void {
      contextStore.clear();
      for (const [key, value] of parentSnapshot) {
        contextStore.set(key, value);
      }
    },
  };
}

export interface ContextScope {
  provide<K extends keyof ContextMap>(key: K, value: ContextMap[K]): void;
  inject<K extends keyof ContextMap>(key: K): ContextMap[K] | undefined;
  consume<K extends keyof ContextMap>(key: K): ContextMap[K];
  restore(): void;
}

export function withContextScope<T>(fn: (scope: ContextScope) => T): T {
  const scope = createContextScope();
  try {
    return fn(scope);
  } finally {
    scope.restore();
  }
}
