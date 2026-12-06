import { z } from 'zod';
import type { Capability } from '../core/capability.js';
import { createCapability } from '../core/capability.js';

export interface PersistingConfig {
  readonly snapshot: boolean;
  readonly restore: boolean;
  readonly sync: boolean;
  readonly undo: boolean;
  readonly storage: 'memory' | 'localStorage' | 'sessionStorage' | 'indexedDB';
}

export interface PersistingApi {
  readonly snapshot: () => PersistedSnapshot;
  readonly restore: (snapshot: PersistedSnapshot) => void;
  readonly undo: () => void;
  readonly redo: () => void;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  readonly history: PersistedSnapshot[];
}

export interface PersistedSnapshot {
  readonly id: string;
  readonly timestamp: number;
  readonly data: unknown;
  readonly metadata: Record<string, unknown>;
}

export const PersistingCapability = createCapability<PersistingConfig, PersistingApi>({
  name: 'persisting',
  version: '1.0.0',
  configSchema: z.object({
    snapshot: z.boolean().default(true),
    restore: z.boolean().default(true),
    sync: z.boolean().default(false),
    undo: z.boolean().default(true),
    storage: z.enum(['memory', 'localStorage', 'sessionStorage', 'indexedDB']).default('memory'),
  }),
  defaultConfig: { snapshot: true, restore: true, sync: false, undo: true, storage: 'memory' },
  api: {} as PersistingApi,
  defaultImpl: (config, emit) => {
    const history: PersistedSnapshot[] = [];
    let currentIndex = -1;

    return {
      snapshot: () => {
        const snap: PersistedSnapshot = {
          id: crypto.randomUUID(),
          timestamp: Date.now(),
          data: {},
          metadata: {},
        };
        history.push(snap);
        currentIndex = history.length - 1;
        if (history.length > 100) history.shift();
        return snap;
      },
      restore: (snapshot) => {
        const idx = history.findIndex((s) => s.id === snapshot.id);
        if (idx >= 0) currentIndex = idx;
      },
      undo: () => {
        if (currentIndex > 0) currentIndex--;
      },
      redo: () => {
        if (currentIndex < history.length - 1) currentIndex++;
      },
      get canUndo() {
        return currentIndex > 0;
      },
      get canRedo() {
        return currentIndex < history.length - 1;
      },
      get history() {
        return history;
      },
    };
  },
  dependencies: [],
});
