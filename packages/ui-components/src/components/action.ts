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

export const actionPropsSchema = z.object({
  variant: z.enum(['primary', 'secondary', 'destructive', 'ghost', 'outline']).default('primary'),
  size: z.enum(['xs', 'sm', 'md', 'lg', 'xl']).default('md'),
  disabled: z.boolean().default(false),
  loading: z.boolean().default(false),
  icon: z.string().optional(),
  iconPosition: z.enum(['start', 'end']).default('start'),
  fullWidth: z.boolean().default(false),
  type: z.enum(['button', 'submit', 'reset']).default('button'),
  ariaLabel: z.string().optional(),
  ariaPressed: z.boolean().optional(),
  ariaExpanded: z.boolean().optional(),
  ariaControls: z.string().optional(),
});

export const actionStateSchema = z.object({
  pressed: z.boolean().default(false),
  focused: z.boolean().default(false),
  hovered: z.boolean().default(false),
});

export const actionEventsSchema = z.object({
  click: z.custom<MouseEvent>(
    (value) => typeof MouseEvent !== 'undefined' && value instanceof MouseEvent
  ),
  hover: z.boolean(),
  focus: z.boolean(),
  keyDown: z.custom<KeyboardEvent>(
    (value) => typeof KeyboardEvent !== 'undefined' && value instanceof KeyboardEvent
  ),
});

export const actionSpec = defineSpec({
  props: actionPropsSchema,
  state: actionStateSchema,
  events: actionEventsSchema,
  derived: {
    isLoading: (_state: any, props: any) => props.loading,
    isDisabled: (_state: any, props: any) => props.disabled || props.loading,
    isPressed: (state: any) => state.pressed,
    isFocused: (state: any) => state.focused,
    isHovered: (state: any) => state.hovered,
    hasIcon: (props: any) => !!props.icon,
  },
});

export type ActionProps = z.infer<typeof actionPropsSchema>;
export type ActionState = z.infer<typeof actionStateSchema>;
export type ActionEvents = z.infer<typeof actionEventsSchema>;

export const ActionComponent = composeComponent({
  name: 'action',
  version: '1.0.0',
  spec: actionSpec,
  capabilities: {
    interactive: InteractiveCapability,
    'data-driven': DataDrivenCapability,
    theming: ThemingCapability,
    accessibilizing: AccessibilizingCapability,
    animating: AnimatingCapability,
    schema: SchemaCapability,
    'ai-enabling': AIEnablingCapability,
  },
  defaults: {
    interactive: { keyboard: true, drag: false },
    theming: { variant: 'primary', size: 'md' },
    animating: { press: 'spring', loading: 'pulse' },
    'ai-enabling': { copilot: false, hints: true, explain: true },
  },
  ai: {
    purpose: 'Trigger an action or command',
    variants: ['primary', 'secondary', 'destructive', 'ghost', 'outline'],
    patterns: [
      'Use primary for main actions',
      'Use destructive for irreversible actions with confirmation',
      'Use ghost for secondary/tertiary actions',
      'Show loading state for async operations',
      'Provide keyboard shortcuts for power users',
    ],
    antiPatterns: [
      'Do not use buttons for navigation (use links)',
      'Do not disable buttons without explanation',
      'Do not use multiple primary buttons in one view',
    ],
    related: ['action-bar', 'chip', 'menu'],
    complexity: 'simple',
    performance: { memoize: true, virtualize: false, lazyLoad: false, bundleSize: 'small' },
    accessibility: {
      roles: ['button'],
      ariaAttributes: ['pressed', 'expanded', 'controls', 'label'],
      keyboardSupport: true,
      screenReaderSupport: true,
    },
  },
  render: ({ props, state, emit, theme, t, ai }) => {
    const actionProps = props as z.infer<typeof actionPropsSchema>;
    const actionState = state as z.infer<typeof actionStateSchema>;
    const isLoading = actionProps.loading;
    const isDisabled = actionProps.disabled || actionProps.loading;
    return html`
    <button
      class=${theme.classes({ variant: actionProps.variant, size: actionProps.size, loading: isLoading, disabled: isDisabled })}
      type=${actionProps.type}
      ?disabled=${isDisabled}
      ?aria-pressed=${actionProps.ariaPressed ?? actionState.pressed}
      ?aria-expanded=${actionProps.ariaExpanded}
      aria-controls=${actionProps.ariaControls ?? ''}
      aria-label=${actionProps.ariaLabel ?? ''}
      aria-busy=${isLoading}
      @click=${(e: MouseEvent) => {
        if (!isDisabled) emit('click', e);
      }}
      @mousedown=${() => emit('hover', true)}
      @mouseup=${() => emit('hover', false)}
      @mouseleave=${() => emit('hover', false)}
      @focus=${() => emit('focus', true)}
      @blur=${() => emit('focus', false)}
      @keydown=${(e: KeyboardEvent) => emit('keyDown', e)}
    >
      ${
        isLoading
          ? html`<sg-loader size="sm" aria-hidden="true"></sg-loader>`
          : actionProps.icon && actionProps.iconPosition === 'start'
            ? html`<sg-glyph name=${actionProps.icon} aria-hidden="true"></sg-glyph>`
            : nothing
      }
      <slot></slot>
      ${
        actionProps.icon && actionProps.iconPosition === 'end'
          ? html`<sg-glyph name=${actionProps.icon} aria-hidden="true"></sg-glyph>`
          : nothing
      }
    </button>
  `;
  },
});
