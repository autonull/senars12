import { z } from 'zod';
import { AccessibilizingCapability } from '../capabilities/accessibilizing.js';
import { AIEnablingCapability } from '../capabilities/ai-enabling.js';
import { AnimatingCapability } from '../capabilities/animating.js';
import { DataDrivenCapability } from '../capabilities/data-driven.js';
import { InteractiveCapability } from '../capabilities/interactive.js';
import { SchemaCapability } from '../capabilities/schema.js';
import { ThemingCapability } from '../capabilities/theming.js';
import { composeComponent, defineSpec } from '../core/component.js';
import type { Component, Spec } from '../core/types.js';
import { html, nothing } from '../core/types.js';

export const popoverPropsSchema = z.object({
  open: z.boolean().default(false),
  trigger: z.enum(['click', 'hover', 'focus', 'manual']).default('click'),
  placement: z
    .enum([
      'top',
      'bottom',
      'left',
      'right',
      'top-start',
      'top-end',
      'bottom-start',
      'bottom-end',
      'left-start',
      'left-end',
      'right-start',
      'right-end',
    ])
    .default('bottom'),
  offset: z.number().default(8),
  flip: z.boolean().default(true),
  shift: z.boolean().default(true),
  arrow: z.boolean().default(true),
  arrowSize: z.number().default(6),
  closeOnClickOutside: z.boolean().default(true),
  closeOnEscape: z.boolean().default(true),
  modal: z.boolean().default(false),
  disabled: z.boolean().default(false),
  ariaLabel: z.string().optional(),
  ariaDescribedBy: z.string().optional(),
});

export const popoverStateSchema = z.object({
  open: z.boolean().default(false),
  focused: z.boolean().default(false),
  hovered: z.boolean().default(false),
});

export const popoverEventsSchema = z.object({
  openChange: z.boolean(),
  close: z.void(),
  focus: z.boolean(),
  hover: z.boolean(),
  keyDown: z.custom<KeyboardEvent>(
    (value) => typeof KeyboardEvent !== 'undefined' && value instanceof KeyboardEvent
  ),
});

export const popoverSpec = defineSpec({
  props: popoverPropsSchema,
  state: popoverStateSchema,
  events: popoverEventsSchema,
  derived: {
    isOpen: (state: any) => state.open,
    isClosed: (state: any) => !state.open,
    isFocused: (state: any) => state.focused,
    isHovered: (state: any) => state.hovered,
  },
});

export type PopoverProps = z.infer<typeof popoverPropsSchema>;
export type PopoverState = z.infer<typeof popoverStateSchema>;
export type PopoverEvents = z.infer<typeof popoverEventsSchema>;

export const PopoverComponent = composeComponent({
  name: 'popover',
  version: '1.0.0',
  spec: popoverSpec,
  capabilities: {
    interactive: InteractiveCapability,
    theming: ThemingCapability,
    animating: AnimatingCapability,
    accessibilizing: AccessibilizingCapability,
    'data-driven': DataDrivenCapability,
    schema: SchemaCapability,
    'ai-enabling': AIEnablingCapability,
  },
  defaults: {
    interactive: { keyboard: true, drag: false },
    theming: { variant: 'popover' },
    animating: { enter: 'fadeIn', exit: 'fadeOut' },
    'ai-enabling': { copilot: false, hints: true, explain: true },
  },
  ai: {
    purpose: 'Display floating content anchored to a trigger element',
    variants: ['tooltip', 'menu', 'dialog', 'dropdown'],
    patterns: [
      'Use click trigger for menus and dropdowns',
      'Use hover trigger for tooltips',
      'Provide arrow for visual anchoring',
      'Close on escape key and click outside',
    ],
    antiPatterns: [
      'Do not nest popovers',
      'Do not use for critical information (use dialog)',
      'Do not trigger on hover for mobile',
    ],
    related: ['tooltip', 'menu', 'dialog', 'dropdown'],
    complexity: 'medium',
    performance: { memoize: true, virtualize: false, lazyLoad: true, bundleSize: 'small' },
    accessibility: {
      roles: ['dialog', 'tooltip', 'menu'],
      ariaAttributes: ['label', 'describedby', 'expanded', 'controls'],
      keyboardSupport: true,
      screenReaderSupport: true,
    },
  },
  render: ({ props, state, emit, theme, t, ai }) => {
    const popoverProps = props as PopoverProps;
    const popoverState = state as PopoverState;
    return html`
    <div
      class=${theme.classes({ variant: 'popover-wrapper', open: popoverState.open })}
      @click=${(e: MouseEvent) => {
        if (popoverProps.trigger === 'click') emit('openChange', !popoverState.open);
      }}
      @mouseenter=${() => {
        if (popoverProps.trigger === 'hover') emit('openChange', true);
      }}
      @mouseleave=${() => {
        if (popoverProps.trigger === 'hover') emit('openChange', false);
      }}
      @focusin=${() => {
        if (popoverProps.trigger === 'focus') emit('openChange', true);
      }}
      @focusout=${() => {
        if (popoverProps.trigger === 'focus') emit('openChange', false);
      }}
      @keydown=${(e: KeyboardEvent) => emit('keyDown', e)}
    >
      <slot name="trigger"></slot>
      ${
        popoverState.open
          ? html`
        <div
          class=${theme.classes({ variant: 'popover-content', placement: popoverProps.placement })}
          role=${popoverProps.modal ? 'dialog' : 'tooltip'}
          aria-label=${popoverProps.ariaLabel ?? ''}
          aria-describedby=${popoverProps.ariaDescribedBy ?? ''}
          @focus=${() => emit('focus', true)}
          @blur=${() => emit('focus', false)}
          @mouseenter=${() => emit('hover', true)}
          @mouseleave=${() => emit('hover', false)}
        >
          ${popoverProps.arrow ? html`<div class=${theme.classes({ variant: 'popover-arrow' })}></div>` : nothing}
          <div class=${theme.classes({ variant: 'popover-body' })}><slot></slot></div>
        </div>
      `
          : nothing
      }
    </div>
  `;
  },
});
