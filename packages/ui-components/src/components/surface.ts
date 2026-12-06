import { z } from 'zod';
import { AccessibilizingCapability } from '../capabilities/accessibilizing.js';
import { AIEnablingCapability } from '../capabilities/ai-enabling.js';
import { DataDrivenCapability } from '../capabilities/data-driven.js';
import { LayoutingCapability } from '../capabilities/layouting.js';
import { PersistingCapability } from '../capabilities/persisting.js';
import { SchemaCapability } from '../capabilities/schema.js';
import { ThemingCapability } from '../capabilities/theming.js';
import { composeComponent, defineSpec } from '../core/component.js';
import type { Component, Spec } from '../core/types.js';
import { html, nothing } from '../core/types.js';

export const surfacePropsSchema = z.object({
  kind: z
    .enum(['panel', 'card', 'drawer', 'header', 'footer', 'sidebar', 'overlay', 'modal'])
    .default('panel'),
  variant: z.enum(['default', 'elevated', 'outlined', 'filled', 'ghost']).default('default'),
  padding: z.enum(['none', 'xs', 'sm', 'md', 'lg', 'xl']).default('md'),
  collapsible: z.boolean().default(false),
  collapsed: z.boolean().default(false),
  docked: z.enum(['left', 'right', 'top', 'bottom']).optional(),
  resizable: z.boolean().default(false),
  scrollable: z.boolean().default(true),
  ariaLabel: z.string().optional(),
  ariaDescribedBy: z.string().optional(),
  role: z.string().optional(),
});

export const surfaceStateSchema = z.object({
  collapsed: z.boolean().default(false),
  focused: z.boolean().default(false),
  hovered: z.boolean().default(false),
  size: z.number().optional(),
});

export const surfaceEventsSchema = z.object({
  collapseChange: z.boolean(),
  resize: z.number(),
  focus: z.boolean(),
  hover: z.boolean(),
  keyDown: z.custom<KeyboardEvent>(
    (value) => typeof KeyboardEvent !== 'undefined' && value instanceof KeyboardEvent
  ),
});

export const surfaceSpec = defineSpec({
  props: surfacePropsSchema,
  state: surfaceStateSchema,
  events: surfaceEventsSchema,
  derived: {
    isCollapsed: (state: any, props: any) =>
      props.collapsible && (state.collapsed ?? props.collapsed),
    isDrawer: (props: any) => props.kind === 'drawer',
    isModal: (props: any) => props.kind === 'modal',
    hasDock: (props: any) => !!props.docked,
    showResizeHandle: (props: any) => props.resizable && !props.collapsible,
  },
});

export type SurfaceProps = z.infer<typeof surfacePropsSchema>;
export type SurfaceState = z.infer<typeof surfaceStateSchema>;
export type SurfaceEvents = z.infer<typeof surfaceEventsSchema>;

export const SurfaceComponent = composeComponent({
  name: 'surface',
  version: '1.0.0',
  spec: surfaceSpec,
  capabilities: {
    layouting: LayoutingCapability,
    theming: ThemingCapability,
    persisting: PersistingCapability,
    accessibilizing: AccessibilizingCapability,
    'data-driven': DataDrivenCapability,
    schema: SchemaCapability,
    'ai-enabling': AIEnablingCapability,
  },
  defaults: {
    layouting: { kind: 'panel' },
    theming: { variant: 'default', padding: 'md' },
    persisting: { snapshot: true, restore: true, undo: false },
    'ai-enabling': { copilot: false, hints: true, explain: true },
  },
  ai: {
    purpose: 'Layout container for organizing content with optional persistence',
    variants: ['panel', 'card', 'drawer', 'header', 'footer', 'sidebar', 'overlay', 'modal'],
    patterns: [
      'Use drawer for persistent navigation',
      'Use card for grouped content',
      'Use modal for focused tasks',
      'Persist collapse state for user preference',
    ],
    antiPatterns: [
      'Do not nest drawers',
      'Do not use modal for non-critical content',
      'Do not persist scroll position without user consent',
    ],
    related: ['panel', 'drawer', 'modal', 'sidebar'],
    complexity: 'medium',
    performance: { memoize: true, virtualize: false, lazyLoad: false, bundleSize: 'small' },
    accessibility: {
      roles: ['region', 'complementary', 'dialog', 'banner', 'contentinfo'],
      ariaAttributes: ['label', 'describedby', 'expanded', 'controls'],
      keyboardSupport: true,
      screenReaderSupport: true,
    },
  },
  render: ({ props, state, emit, theme, t, ai }) => {
    const surfaceProps = props as z.infer<typeof surfacePropsSchema>;
    const surfaceState = state as z.infer<typeof surfaceStateSchema>;
    const isCollapsed = surfaceState.isCollapsed;
    const paddingClass = theme.classes({ variant: 'surface-padding', size: surfaceProps.padding });
    const variantClass = theme.classes({
      variant: 'surface',
      subVariant: surfaceProps.variant,
      kind: surfaceProps.kind,
    });

    return html`
      <div
        class=${theme.classes({ variant: 'surface-wrapper', kind: surfaceProps.kind, docked: surfaceProps.docked, collapsed: isCollapsed })}
        role=${surfaceProps.role ?? (surfaceProps.kind === 'drawer' ? 'complementary' : surfaceProps.kind === 'modal' ? 'dialog' : 'region')}
        aria-label=${surfaceProps.ariaLabel ?? ''}
        aria-describedby=${surfaceProps.ariaDescribedBy ?? ''}
        aria-expanded=${!isCollapsed}
        @focus=${() => emit('focus', true)}
        @blur=${() => emit('focus', false)}
        @mouseenter=${() => emit('hover', true)}
        @mouseleave=${() => emit('hover', false)}
        @keydown=${(e: KeyboardEvent) => emit('keyDown', e)}
      >
        ${
          surfaceProps.collapsible && !isCollapsed
            ? html`
          <button
            class=${theme.classes({ variant: 'surface-collapse-trigger' })}
            @click=${() => emit('collapseChange', !isCollapsed)}
            aria-label=${isCollapsed ? t('surface.expand') : t('surface.collapse')}
            aria-expanded=${!isCollapsed}
          >
            <sg-glyph name=${isCollapsed ? 'chevron-right' : 'chevron-left'} aria-hidden="true"></sg-glyph>
          </button>
        `
            : nothing
        }
        <div class=${variantClass}>
          <div class=${paddingClass}><slot></slot></div>
        </div>
        ${
          surfaceProps.resizable && !isCollapsed
            ? html`
          <div
            class=${theme.classes({ variant: 'surface-resize-handle', docked: surfaceProps.docked })}
            role="separator"
            aria-orientation=${surfaceProps.docked === 'left' || surfaceProps.docked === 'right' ? 'vertical' : 'horizontal'}
          ></div>
        `
            : nothing
        }
      </div>
    `;
  },
});
