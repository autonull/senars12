import { z } from 'zod';
import type { Capability } from '../core/capability.js';
import { createCapability } from '../core/capability.js';

export interface CollaboratingConfig {
  readonly presence: boolean;
  readonly cursors: boolean;
  readonly locks: boolean;
  readonly crdt: boolean;
}

export interface CollaboratingApi {
  readonly join: (room: string, user: User) => Promise<void>;
  readonly leave: (room: string) => Promise<void>;
  readonly cursor: (room: string, position: CursorPosition) => void;
  readonly lock: (resource: string, user: string) => Promise<boolean>;
  readonly unlock: (resource: string, user: string) => Promise<void>;
  readonly onPresence: (callback: (users: User[]) => void) => () => void;
  readonly onCursor: (callback: (cursors: Cursor[]) => void) => () => void;
}

export interface User {
  readonly id: string;
  readonly name: string;
  readonly color: string;
  readonly avatar?: string;
}

export interface CursorPosition {
  readonly x: number;
  readonly y: number;
  readonly element?: string;
}

export interface Cursor {
  readonly user: User;
  readonly position: CursorPosition;
  readonly timestamp: number;
}

export const CollaboratingCapability = createCapability<CollaboratingConfig, CollaboratingApi>({
  name: 'collaborating',
  version: '1.0.0',
  configSchema: z.object({
    presence: z.boolean().default(true),
    cursors: z.boolean().default(true),
    locks: z.boolean().default(false),
    crdt: z.boolean().default(false),
  }),
  defaultConfig: { presence: true, cursors: true, locks: false, crdt: false },
  api: {} as CollaboratingApi,
  defaultImpl: (config, emit) => ({
    join: async (room, user) => emit('join', { room, user }),
    leave: async (room) => emit('leave', room),
    cursor: (room, position) => emit('cursor', { room, position }),
    lock: async (resource, user) => true,
    unlock: async (resource, user) => emit('unlock', { resource, user }),
    onPresence: (callback) => {
      emit('presence', []);
      return () => {};
    },
    onCursor: (callback) => {
      emit('cursors', []);
      return () => {};
    },
  }),
  dependencies: ['persisting'],
});
