import { z } from 'zod';
import type { Capability } from '../core/capability.js';
import { createCapability } from '../core/capability.js';

export interface InteractiveConfig {
  readonly keyboard: boolean;
  readonly drag: boolean;
  readonly hover: boolean;
  readonly focus: boolean;
  readonly shortcuts?: Record<string, string>;
}

export interface InteractiveApi {
  readonly onClick: (event: MouseEvent) => void;
  readonly onHover: (hovering: boolean) => void;
  readonly onFocus: (focused: boolean) => void;
  readonly onKeyDown: (event: KeyboardEvent) => void;
  readonly onDragStart: (event: DragEvent) => void;
  readonly onDragOver: (event: DragEvent) => void;
  readonly onDrop: (event: DragEvent) => void;
  readonly onDragEnd: (event: DragEvent) => void;
}

export const InteractiveCapability = createCapability<InteractiveConfig, InteractiveApi>({
  name: 'interactive',
  version: '1.0.0',
  configSchema: z.object({
    keyboard: z.boolean().default(true),
    drag: z.boolean().default(false),
    hover: z.boolean().default(true),
    focus: z.boolean().default(true),
    shortcuts: z.record(z.string(), z.string()).optional(),
  }),
  defaultConfig: {
    keyboard: true,
    drag: false,
    hover: true,
    focus: true,
  },
  api: {} as InteractiveApi,
  defaultImpl: (config, emit) => ({
    onClick: (event: MouseEvent) => emit('click', event),
    onHover: (hovering: boolean) => emit('hover', hovering),
    onFocus: (focused: boolean) => emit('focus', focused),
    onKeyDown: (event: KeyboardEvent) => {
      if (config.keyboard) emit('keyDown', event);
      if (config.shortcuts) {
        const key = `${event.ctrlKey ? 'ctrl+' : ''}${event.shiftKey ? 'shift+' : ''}${event.altKey ? 'alt+' : ''}${event.key.toLowerCase()}`;
        if (config.shortcuts[key]) emit('shortcut', config.shortcuts[key]);
      }
    },
    onDragStart: (event: DragEvent) => {
      if (config.drag) emit('dragStart', event);
    },
    onDragOver: (event: DragEvent) => {
      if (config.drag) emit('dragOver', event);
    },
    onDrop: (event: DragEvent) => {
      if (config.drag) emit('drop', event);
    },
    onDragEnd: (event: DragEvent) => {
      if (config.drag) emit('dragEnd', event);
    },
  }),
  dependencies: [],
});

export function createInteractiveConfig(
  overrides: Partial<InteractiveConfig> = {}
): InteractiveConfig {
  return {
    keyboard: true,
    drag: false,
    hover: true,
    focus: true,
    ...overrides,
  };
}

export const interactiveCapabilityDependencies = ['emitting'] as const;
