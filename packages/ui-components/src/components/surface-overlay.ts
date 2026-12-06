import { z } from 'zod';
import { AccessibilizingCapability } from '../capabilities/accessibilizing.js';
import { AIEnablingCapability } from '../capabilities/ai-enabling.js';
import { AnimatingCapability } from '../capabilities/animating.js';
import { DataDrivenCapability } from '../capabilities/data-driven.js';
import { InteractiveCapability } from '../capabilities/interactive.js';
import { InternationalizingCapability } from '../capabilities/internationalizing.js';
import { LayoutingCapability } from '../capabilities/layouting.js';
import { PersistingCapability } from '../capabilities/persisting.js';
import { SchemaCapability } from '../capabilities/schema.js';
import { ThemingCapability } from '../capabilities/theming.js';
import { composeComponent, defineSpec } from '../core/component.js';
import { html, nothing } from '../core/types.js';

export const surfaceOverlayPropsSchema = z.object({
  side: z.enum(['top', 'right', 'bottom', 'left']).default('right'),
  size: z.string().default('320px'),
  offset: z.string().default('0'),
  modal: z.boolean().default(false),
  dismissible: z.boolean().default(true),
  backdrop: z.boolean().default(true),
  persistKey: z.string().default(''),
  ariaLabel: z.string().optional(),
  ariaDescribedBy: z.string().optional(),
});

export const surfaceOverlayStateSchema = z.object({
  open: z.boolean().default(false),
  restoring: z.boolean().default(false),
  width: z.number().default(0),
  height: z.number().default(0),
  zIndex: z.number().int().default(0),
});

export const surfaceOverlayEventsSchema = z.object({
  open: z.boolean(),
  close: z.string(),
  backdropClick: z.boolean(),
  escape: z.boolean(),
  restore: z.boolean(),
  resize: z.object({ width: z.number(), height: z.number() }),
});

export const surfaceOverlaySpec = defineSpec({
  props: surfaceOverlayPropsSchema,
  state: surfaceOverlayStateSchema,
  events: surfaceOverlayEventsSchema,
  derived: {
    isOpen: (state: any) => !!state.open,
    isModal: (props: any) => !!props.modal,
    isDismissible: (props: any) => !!props.dismissible,
    hasBackdrop: (props: any) => !!props.backdrop && !!props.modal,
    isPersistent: (props: any) =>
      typeof props.persistKey === 'string' && props.persistKey.length > 0,
    isVertical: (props: any) => props.side === 'top' || props.side === 'bottom',
    transformOrigin: (props: any) => props.side,
  },
});

export type SurfaceOverlayProps = z.infer<typeof surfaceOverlayPropsSchema>;
export type SurfaceOverlayState = z.infer<typeof surfaceOverlayStateSchema>;
export type SurfaceOverlayEvents = z.infer<typeof surfaceOverlayEventsSchema>;

export const SurfaceOverlayComponent = composeComponent({
  name: 'surface-overlay',
  version: '1.0.0',
  spec: surfaceOverlaySpec,
  capabilities: {
    theming: ThemingCapability,
    layouting: LayoutingCapability,
    interactive: InteractiveCapability,
    internationalizing: InternationalizingCapability,
    accessibilizing: AccessibilizingCapability,
    animating: AnimatingCapability,
    persisting: PersistingCapability,
    'data-driven': DataDrivenCapability,
    schema: SchemaCapability,
    'ai-enabling': AIEnablingCapability,
  },
  defaults: {
    theming: { variant: 'surface-overlay' },
    layouting: { inline: false },
    interactive: { keyboard: true, hover: true },
    animating: { reducedMotion: false },
    persisting: {
      snapshot: true,
      restore: true,
      sync: false,
      undo: false,
      storage: 'localStorage',
    },
    'ai-enabling': { copilot: false, hints: true, explain: true },
  },
  ai: {
    purpose: 'Overlay a sliding surface panel with modal, dismissible, and persisted state',
    variants: ['top', 'right', 'bottom', 'left', 'modal'],
    patterns: [
      'Restore open state from the persist key',
      'Trap focus while modal and restore on close',
      'Close on Escape and backdrop click when dismissible',
    ],
    antiPatterns: [
      'Do not stack more than one modal overlay',
      'Do not persist transient open state without a key',
      'Do not animate when reduced motion is requested',
    ],
    related: ['surface', 'popover', 'focus', 'aspects'],
    complexity: 'medium',
    performance: { memoize: true, virtualize: false, lazyLoad: true, bundleSize: 'small' },
    accessibility: {
      roles: ['dialog', 'complementary'],
      ariaAttributes: ['label', 'describedby', 'modal'],
      keyboardSupport: true,
      screenReaderSupport: true,
    },
  },
  render: ({ props, state, emit, theme, t }) => {
    const p = props as SurfaceOverlayProps;
    const s = state as SurfaceOverlayState;
    return html`
      <div
        class=${theme.classes({ variant: 'surface-overlay', side: p.side, modal: p.modal, open: s.open })}
        style=${`--overlay-size: ${p.size}; --overlay-offset: ${p.offset}; z-index: ${s.zIndex};`}
        role=${p.modal ? 'dialog' : 'complementary'}
        aria-label=${p.ariaLabel ?? t('surfaceOverlay.label')}
        aria-describedby=${p.ariaDescribedBy ?? ''}
        aria-modal=${p.modal ? 'true' : nothing}
        data-open=${s.open || undefined}
        data-restoring=${s.restoring || undefined}
        @keydown=${(e: KeyboardEvent) => {
          if (e.key === 'Escape' && p.dismissible) emit('escape', true);
        }}
      >
        ${
          p.backdrop && p.modal
            ? html`<div class=${theme.classes({ variant: 'surface-overlay-backdrop' })}
              @click=${() => {
                if (p.dismissible) emit('backdropClick', true);
              }}></div>`
            : nothing
        }
        <div class=${theme.classes({ variant: 'surface-overlay-panel' })}>
          <header class=${theme.classes({ variant: 'surface-overlay-header' })}>
            <slot name="header"></slot>
            ${
              p.dismissible
                ? html`<sg-action variant="ghost" size="sm" icon="x"
                  @click=${() => emit('close', 'button')} aria-label=${t('surfaceOverlay.close')}></sg-action>`
                : nothing
            }
          </header>
          <div class=${theme.classes({ variant: 'surface-overlay-body' })}><slot></slot></div>
          <footer class=${theme.classes({ variant: 'surface-overlay-footer' })}><slot name="footer"></slot></footer>
        </div>
      </div>
    `;
  },
});
