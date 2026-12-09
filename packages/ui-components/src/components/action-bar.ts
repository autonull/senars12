import { z } from 'zod';
import { AccessibilizingCapability } from '../capabilities/accessibilizing.js';
import { AIEnablingCapability } from '../capabilities/ai-enabling.js';
import { DataDrivenCapability } from '../capabilities/data-driven.js';
import { InteractiveCapability } from '../capabilities/interactive.js';
import { LayoutingCapability } from '../capabilities/layouting.js';
import { SchemaCapability } from '../capabilities/schema.js';
import { ThemingCapability } from '../capabilities/theming.js';
import { composeComponent, defineSpec } from '../core/component.js';
import type { Component, Spec } from '../core/types.js';
import { html, nothing } from '../core/types.js';

export const actionBarPropsSchema = z.object({
  variant: z.enum(['toolbar', 'tabs', 'breadcrumb', 'pagination', 'header']).default('toolbar'),
  groups: z.array(z.string()).default([]),
  orientation: z.enum(['horizontal', 'vertical']).default('horizontal'),
  overflow: z.enum(['scroll', 'menu', 'hidden']).default('scroll'),
  ariaLabel: z.string().optional(),
  ariaOrientation: z.enum(['horizontal', 'vertical']).optional(),
});

export const actionBarStateSchema = z.object({
  focusedIndex: z.number().default(-1),
  overflowOpen: z.boolean().default(false),
});

export const actionBarEventsSchema = z.object({
  action: z.object({ group: z.string(), action: z.string() }),
  groupChange: z.string(),
  focus: z.boolean(),
  keyDown: z.custom<KeyboardEvent>(
    (value) => typeof KeyboardEvent !== 'undefined' && value instanceof KeyboardEvent
  ),
});

export const actionBarSpec = defineSpec({
  props: actionBarPropsSchema,
  state: actionBarStateSchema,
  events: actionBarEventsSchema,
  derived: {
    hasGroups: (props: any) => props.groups.length > 0,
    isHorizontal: (props: any) => props.orientation === 'horizontal',
    showOverflow: (props: any, state: any) => props.overflow === 'menu' && state.overflowOpen,
  },
});

export type ActionBarProps = z.infer<typeof actionBarPropsSchema>;
export type ActionBarState = z.infer<typeof actionBarStateSchema>;
export type ActionBarEvents = z.infer<typeof actionBarEventsSchema>;

export const ActionBarComponent = composeComponent({
  name: 'action-bar',
  version: '1.0.0',
  spec: actionBarSpec,
  capabilities: {
    interactive: InteractiveCapability,
    layouting: LayoutingCapability,
    theming: ThemingCapability,
    accessibilizing: AccessibilizingCapability,
    'data-driven': DataDrivenCapability,
    schema: SchemaCapability,
    'ai-enabling': AIEnablingCapability,
  },
  defaults: {
    interactive: { keyboard: true, shortcuts: true },
    layouting: { orientation: 'horizontal', gap: 'sm' },
    theming: { variant: 'toolbar' },
    'ai-enabling': { copilot: false, hints: true, explain: true },
  },
  ai: {
    purpose: 'Grouped action controls for toolbars, tabs, and navigation',
    variants: ['toolbar', 'tabs', 'breadcrumb', 'pagination', 'header'],
    patterns: [
      'Group related actions with separators',
      'Use keyboard navigation with arrow keys',
      'Provide overflow menu for small screens',
      'Support custom action groups',
    ],
    antiPatterns: [
      'Do not exceed 7 groups',
      'Do not mix destructive and primary actions without separation',
      'Do not use for single actions',
    ],
    related: ['action', 'menu', 'tabs', 'breadcrumb'],
    complexity: 'medium',
    performance: { memoize: true, virtualize: false, lazyLoad: false, bundleSize: 'small' },
    accessibility: {
      roles: ['toolbar', 'tablist', 'navigation', 'group'],
      ariaAttributes: ['label', 'orientation', 'selected', 'controls', 'expanded'],
      keyboardSupport: true,
      screenReaderSupport: true,
    },
  },
  render: ({ props: rawProps, state, emit, theme, t, ai }) => {
    const props = rawProps as ActionBarProps;
    return html`
    <div
      class=${theme.classes({ variant: 'action-bar', subVariant: props.variant, orientation: props.orientation })}
      role=${props.variant === 'tabs' ? 'tablist' : props.variant === 'breadcrumb' ? 'navigation' : 'toolbar'}
      aria-label=${props.ariaLabel ?? ''}
      aria-orientation=${props.ariaOrientation ?? props.orientation}
      @focus=${() => emit('focus', true)}
      @blur=${() => emit('focus', false)}
      @keydown=${(e: KeyboardEvent) => emit('keyDown', e)}
    >
      ${props.groups.map(
        (group) => html`
        <div class=${theme.classes({ variant: 'action-bar-group', group })}>
          <slot name=${group}></slot>
        </div>
      `
      )}
      ${!props.groups.length ? html`<slot></slot>` : nothing}
    </div>
  `;
  },
});
