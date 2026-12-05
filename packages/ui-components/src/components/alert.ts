import { z } from 'zod';
import { html, nothing } from '../core/types.js';
import type { Component, Spec } from '../core/types.js';
import { composeComponent, defineSpec } from '../core/component.js';
import { InteractiveCapability } from '../capabilities/interactive.js';
import { ThemingCapability } from '../capabilities/theming.js';
import { AccessibilizingCapability } from '../capabilities/accessibilizing.js';
import { AnimatingCapability } from '../capabilities/animating.js';
import { AIEnablingCapability } from '../capabilities/ai-enabling.js';

export const alertPropsSchema = z.object({
  variant: z.enum(['info', 'success', 'warning', 'destructive', 'neutral']).default('info'),
  severity: z.enum(['low', 'medium', 'high', 'critical']).default('medium'),
  title: z.string().optional(),
  description: z.string().optional(),
  dismissible: z.boolean().default(false),
  action: z.object({ label: z.string(), variant: z.enum(['primary', 'secondary', 'ghost']).default('primary') }).optional(),
  icon: z.boolean().default(true),
  iconName: z.string().optional(),
  role: z.enum(['alert', 'status', 'log', 'marquee']).default('alert'),
  ariaLive: z.enum(['polite', 'assertive', 'off']).default('polite'),
  ariaLabel: z.string().optional(),
  autoDismiss: z.number().positive().optional(),
});

export const alertStateSchema = z.object({
  visible: z.boolean().default(true),
  dismissed: z.boolean().default(false),
});

export const alertEventsSchema = z.object({
  dismiss: z.void(),
  action: z.void(),
  focus: z.boolean(),
  hover: z.boolean(),
});

export const alertSpec = defineSpec({
  props: alertPropsSchema,
  state: alertStateSchema,
  events: alertEventsSchema,
  derived: {
    isVisible: (state: any) => state.visible && !state.dismissed,
    isDismissible: (props: any) => props.dismissible,
    hasAction: (props: any) => !!props.action,
    hasTitle: (props: any) => !!props.title,
    severityClass: (props: any) => `alert-${props.severity}`,
  },
});

export type AlertProps = z.infer<typeof alertPropsSchema>;
export type AlertState = z.infer<typeof alertStateSchema>;
export type AlertEvents = z.infer<typeof alertEventsSchema>;

const iconMap: Record<string, string> = {
  info: '<circle cx="12" cy="12" r="10" stroke="currentColor" stroke-width="2" fill="none"/><line x1="12" y1="16" x2="12" y2="12" stroke="currentColor" stroke-width="2"/><line x1="12" y1="8" x2="12.01" y2="8" stroke="currentColor" stroke-width="2"/>',
  success: '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
  warning: '<path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13" stroke="currentColor" stroke-width="2"/><line x1="12" y1="17" x2="12.01" y2="17" stroke="currentColor" stroke-width="2"/>',
  destructive: '<circle cx="12" cy="12" r="10" stroke="currentColor" stroke-width="2" fill="none"/><line x1="15" y1="9" x2="9" y2="15" stroke="currentColor" stroke-width="2"/><line x1="9" y1="9" x2="15" y2="15" stroke="currentColor" stroke-width="2"/>',
  neutral: '<circle cx="12" cy="12" r="10" stroke="currentColor" stroke-width="2" fill="none"/><line x1="8" y1="12" x2="16" y2="12" stroke="currentColor" stroke-width="2"/>',
};

export const AlertComponent = composeComponent({
  name: 'alert',
  version: '1.0.0',
  spec: alertSpec,
  capabilities: {
    interactive: InteractiveCapability,
    theming: ThemingCapability,
    accessibilizing: AccessibilizingCapability,
    animating: AnimatingCapability,
    'ai-enabling': AIEnablingCapability,
  },
  defaults: {
    interactive: { keyboard: true },
    theming: { variant: 'info' },
    animating: { enter: 'slideUp', exit: 'fadeOut' },
    'ai-enabling': { copilot: false, hints: true, explain: true },
  },
  ai: {
    purpose: 'Display important messages requiring user attention',
    variants: ['info', 'success', 'warning', 'destructive', 'neutral'],
    patterns: [
      'Use appropriate variant for message type',
      'Make dismissible for non-critical alerts',
      'Provide action for recoverable errors',
      'Use auto-dismiss for transient messages',
    ],
    antiPatterns: [
      'Do not use for validation errors (use field error)',
      'Do not stack more than 3 alerts',
      'Do not use critical severity without action',
    ],
    related: ['toast', 'banner', 'notification', 'dialog'],
    complexity: 'simple',
    performance: { memoize: true, virtualize: false, lazyLoad: false, bundleSize: 'small' },
    accessibility: { roles: ['alert', 'status', 'log'], ariaAttributes: ['live', 'label', 'describedby', 'atomic'], keyboardSupport: true, screenReaderSupport: true },
  },
  render: ({ props, state, emit, theme, t, ai }) => {
    if (!state.isVisible) return nothing;

    const icon = props.iconName ? iconMap[props.iconName] : iconMap[props.variant];

    return html`
      <div
        class=${theme.classes({ variant: 'alert', subVariant: props.variant, severity: props.severity, dismissible: props.dismissible })}
        role=${props.role}
        aria-live=${props.ariaLive}
        aria-label=${props.ariaLabel ?? ''}
        @focus=${() => emit('focus', true)}
        @blur=${() => emit('focus', false)}
        @mouseenter=${() => emit('hover', true)}
        @mouseleave=${() => emit('hover', false)}
      >
        ${props.icon ? html`
          <div class=${theme.classes({ variant: 'alert-icon', color: props.variant })}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">${icon}</svg>
          </div>
        ` : nothing}
        <div class=${theme.classes({ variant: 'alert-content' })}>
          ${props.title ? html`<div class=${theme.classes({ variant: 'alert-title' })}>${props.title}</div>` : nothing}
          ${props.description ? html`<div class=${theme.classes({ variant: 'alert-description' })}>${props.description}</div>` : nothing}
          <slot></slot>
        </div>
        ${props.action ? html`
          <sg-action
            variant=${props.action.variant}
            size="sm"
            @click=${() => emit('action')}
          >
            ${props.action.label}
          </sg-action>
        ` : nothing}
        ${props.dismissible ? html`
          <button
            class=${theme.classes({ variant: 'alert-dismiss' })}
            @click=${() => emit('dismiss')}
            aria-label=${t('alert.dismiss')}
          >
            <sg-glyph name="x" size="sm" aria-hidden="true"></sg-glyph>
          </button>
        ` : nothing}
      </div>
    `;
  },
});