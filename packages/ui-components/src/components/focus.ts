import { z } from 'zod';
import { AccessibilizingCapability } from '../capabilities/accessibilizing.js';
import { AIEnablingCapability } from '../capabilities/ai-enabling.js';
import { DataDrivenCapability } from '../capabilities/data-driven.js';
import { InteractiveCapability } from '../capabilities/interactive.js';
import { InternationalizingCapability } from '../capabilities/internationalizing.js';
import { LayoutingCapability } from '../capabilities/layouting.js';
import { SchemaCapability } from '../capabilities/schema.js';
import { ThemingCapability } from '../capabilities/theming.js';
import { composeComponent, defineSpec } from '../core/component.js';
import { html, nothing } from '../core/types.js';

export const focusPropsSchema = z.object({
  scope: z.enum(['self', 'workspace', 'global', 'custom']).default('self'),
  trap: z.boolean().default(false),
  restore: z.boolean().default(true),
  autoFocus: z.boolean().default(false),
  initialSelector: z.string().optional(),
  includeFocusables: z.array(z.string()).default([]),
  excludeFocusables: z.array(z.string()).default([]),
  ariaLabel: z.string().optional(),
});

export const focusStateSchema = z.object({
  active: z.boolean().default(false),
  trapped: z.boolean().default(false),
  focusedElement: z.string().optional(),
  focusableCount: z.number().int().default(0),
});

export const focusEventsSchema = z.object({
  focusEnter: z.object({ scope: z.string() }),
  focusExit: z.object({ scope: z.string() }),
  trap: z.boolean(),
  invalidTab: z.custom<KeyboardEvent>(
    (value) => typeof KeyboardEvent !== 'undefined' && value instanceof KeyboardEvent
  ),
});

export const focusSpec = defineSpec({
  props: focusPropsSchema,
  state: focusStateSchema,
  events: focusEventsSchema,
  derived: {
    isTrapped: (props: any) => !!props.trap,
    isScoped: (props: any) => props.scope !== 'global',
    shouldRestore: (props: any) => !!props.restore,
    isCustom: (props: any) => props.scope === 'custom',
    selector: (props: any) =>
      props.initialSelector ??
      '[autofocus], button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
    getFocusableSelectors: (props: any) => {
      const base =
        props.initialSelector ??
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';
      return base;
    },
  },
});

export type FocusProps = z.infer<typeof focusPropsSchema>;
export type FocusState = z.infer<typeof focusStateSchema>;
export type FocusEvents = z.infer<typeof focusEventsSchema>;

export const FocusComponent = composeComponent({
  name: 'focus',
  version: '1.0.0',
  spec: focusSpec,
  capabilities: {
    theming: ThemingCapability,
    layouting: LayoutingCapability,
    interactive: InteractiveCapability,
    internationalizing: InternationalizingCapability,
    accessibilizing: AccessibilizingCapability,
    'data-driven': DataDrivenCapability,
    schema: SchemaCapability,
    'ai-enabling': AIEnablingCapability,
  },
  defaults: {
    theming: { variant: 'focus' },
    layouting: { inline: false },
    interactive: { keyboard: true },
    'ai-enabling': { copilot: false, hints: true, explain: true },
  },
  ai: {
    purpose: 'Manage keyboard focus scope, trapping, and restoration',
    variants: ['self', 'workspace', 'global', 'custom'],
    patterns: [
      'Trap focus in modals and dialogs',
      'Restore focus to the trigger on close',
      'Scope focus to a workspace for app-shell navigation',
      'Provide a visible focus indicator for accessibility',
    ],
    antiPatterns: [
      'Do not trap focus without a keyboard escape',
      'Do not steal focus on page load without justification',
      'Do not use focus scope for unrelated components',
    ],
    related: ['action', 'field', 'popover', 'surface'],
    complexity: 'medium',
    performance: { memoize: true, virtualize: false, lazyLoad: false, bundleSize: 'small' },
    accessibility: {
      roles: ['group'],
      ariaAttributes: ['label', 'describedby'],
      keyboardSupport: true,
      screenReaderSupport: true,
    },
  },
  render: ({ props, state, emit, theme, t, ai }) => {
    const focusProps = props as FocusProps;
    const focusState = state as FocusState;
    const isTrapped = focusState.trapped;
    return html`
      <div
        class=${theme.classes({ variant: 'focus', scope: focusProps.scope, trapped: isTrapped })}
        role="group"
        aria-label=${focusProps.ariaLabel ?? t('focus.scope', { scope: focusProps.scope })}
        data-scope=${focusProps.scope}
        data-trap=${isTrapped || undefined}
        data-active=${focusState.active || undefined}
        tabindex="-1"
        @focusin=${(e: FocusEvent) => {
          if (!focusState.active) emit('focusEnter', { scope: focusProps.scope });
        }}
        @focusout=${(e: FocusEvent) => {
          if (focusProps.restore && !e.relatedTarget)
            emit('focusExit', { scope: focusProps.scope });
        }}
        @keydown=${(e: KeyboardEvent) => {
          if (e.key !== 'Tab') return;
          const trap = focusProps.trap || focusState.trapped;
          if (!trap) return;
          const focusables = (e.currentTarget as HTMLElement).querySelectorAll<HTMLElement>(
            focusProps.initialSelector ??
              'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
          );
          if (focusables.length === 0) return;
          const first = focusables[0];
          const last = focusables[focusables.length - 1];
          if (!first || !last) return;
          if (
            e.shiftKey &&
            (document.activeElement === first || document.activeElement === e.currentTarget)
          ) {
            e.preventDefault();
            last.focus();
            emit('invalidTab', e);
          } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault();
            first.focus();
            emit('invalidTab', e);
          }
        }}
      >
        <slot></slot>
      </div>
    `;
  },
});
