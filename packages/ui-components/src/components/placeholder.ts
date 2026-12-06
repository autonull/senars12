import { z } from 'zod';
import { AccessibilizingCapability } from '../capabilities/accessibilizing.js';
import { AIEnablingCapability } from '../capabilities/ai-enabling.js';
import { AnimatingCapability } from '../capabilities/animating.js';
import { DataDrivenCapability } from '../capabilities/data-driven.js';
import { InternationalizingCapability } from '../capabilities/internationalizing.js';
import { LayoutingCapability } from '../capabilities/layouting.js';
import { SchemaCapability } from '../capabilities/schema.js';
import { ThemingCapability } from '../capabilities/theming.js';
import { composeComponent, defineSpec } from '../core/component.js';
import type { Component, Spec } from '../core/types.js';
import { html, nothing } from '../core/types.js';

export const placeholderPropsSchema = z.object({
  variant: z
    .enum(['text', 'card', 'table', 'list', 'chart', 'code', 'image', 'custom'])
    .default('text'),
  lines: z.number().int().positive().default(3),
  lineHeight: z.enum(['sm', 'md', 'lg']).default('md'),
  showAnimation: z.boolean().default(true),
  animation: z.enum(['pulse', 'wave', 'shimmer', 'none']).default('pulse'),
  title: z.string().optional(),
  description: z.string().optional(),
  action: z
    .object({
      label: z.string(),
      variant: z.enum(['primary', 'secondary', 'ghost']).default('primary'),
    })
    .optional(),
  ariaLabel: z.string().optional(),
  ariaDescribedBy: z.string().optional(),
});

export const placeholderStateSchema = z.object({
  animating: z.boolean().default(true),
});

export const placeholderEventsSchema = z.object({
  action: z.void(),
  focus: z.boolean(),
  hover: z.boolean(),
});

export const placeholderSpec = defineSpec({
  props: placeholderPropsSchema,
  state: placeholderStateSchema,
  events: placeholderEventsSchema,
  derived: {
    isAnimating: (state: any, props: any) => props.showAnimation && props.animation !== 'none',
    hasTitle: (props: any) => !!props.title,
    hasDescription: (props: any) => !!props.description,
    hasAction: (props: any) => !!props.action,
  },
});

export type PlaceholderProps = z.infer<typeof placeholderPropsSchema>;
export type PlaceholderState = z.infer<typeof placeholderStateSchema>;
export type PlaceholderEvents = z.infer<typeof placeholderEventsSchema>;

export const PlaceholderComponent = composeComponent({
  name: 'placeholder',
  version: '1.0.0',
  spec: placeholderSpec,
  capabilities: {
    theming: ThemingCapability,
    layouting: LayoutingCapability,
    internationalizing: InternationalizingCapability,
    animating: AnimatingCapability,
    accessibilizing: AccessibilizingCapability,
    'data-driven': DataDrivenCapability,
    schema: SchemaCapability,
    'ai-enabling': AIEnablingCapability,
  },
  defaults: {
    theming: { variant: 'text' },
    layouting: { gap: 'md' },
    animating: { animation: 'pulse' },
    'ai-enabling': { copilot: false, hints: true, explain: true },
  },
  ai: {
    purpose: 'Display loading placeholders for content that is not yet available',
    variants: ['text', 'card', 'table', 'list', 'chart', 'code', 'image', 'custom'],
    patterns: [
      'Match placeholder structure to actual content',
      'Use appropriate variant for content type',
      'Animate to indicate loading state',
      'Provide accessible label for screen readers',
    ],
    antiPatterns: [
      'Do not use for error states',
      'Do not show for content that loads instantly',
      'Do not use overly complex placeholders',
    ],
    related: ['skeleton', 'loader', 'empty-state'],
    complexity: 'simple',
    performance: { memoize: true, virtualize: false, lazyLoad: true, bundleSize: 'small' },
    accessibility: {
      roles: ['status', 'img', 'text'],
      ariaAttributes: ['label', 'describedby', 'live', 'busy'],
      keyboardSupport: false,
      screenReaderSupport: true,
    },
  },
  render: ({ props, state, emit, theme, t, ai }) => {
    const placeholderProps = props as PlaceholderProps;
    const placeholderState = state as PlaceholderState;
    const variantStyles = theme.classes({
      variant: 'placeholder',
      subVariant: placeholderProps.variant,
    });
    const animationClass = placeholderState.isAnimating
      ? theme.classes({ variant: 'placeholder-animation', animation: placeholderProps.animation })
      : '';

    const renderLines = () => {
      const lines = [];
      for (let i = 0; i < placeholderProps.lines; i++) {
        const width = i === placeholderProps.lines - 1 ? '60%' : '100%';
        lines.push(html`
          <div
            class=${theme.classes({ variant: 'placeholder-line', lineHeight: placeholderProps.lineHeight, animation: animationClass })}
            style="width: ${width};"
          ></div>
        `);
      }
      return lines;
    };

    const renderVariant = () => {
      switch (placeholderProps.variant) {
        case 'card':
          return html`
            <div class=${theme.classes({ variant: 'placeholder-card' })}>
              <div class=${theme.classes({ variant: 'placeholder-image', animation: animationClass })}></div>
              <div class=${theme.classes({ variant: 'placeholder-body' })}>
                ${placeholderProps.title ? html`<div class=${theme.classes({ variant: 'placeholder-title', animation: animationClass })}></div>` : nothing}
                ${renderLines()}
              </div>
            </div>
          `;
        case 'table':
          return html`
            <div class=${theme.classes({ variant: 'placeholder-table' })}>
              <div class=${theme.classes({ variant: 'placeholder-header', animation: animationClass })}>
                ${Array.from({ length: 4 }, (_, i) => html`<div class=${theme.classes({ variant: 'placeholder-cell', animation: animationClass })}></div>`)}
              </div>
              ${Array.from(
                { length: 5 },
                () => html`
                <div class=${theme.classes({ variant: 'placeholder-row', animation: animationClass })}>
                  ${Array.from({ length: 4 }, () => html`<div class=${theme.classes({ variant: 'placeholder-cell', animation: animationClass })}></div>`)}
                </div>
              `
              )}
            </div>
          `;
        case 'list':
          return html`
            <div class=${theme.classes({ variant: 'placeholder-list' })}>
              ${Array.from(
                { length: placeholderProps.lines },
                () => html`
                <div class=${theme.classes({ variant: 'placeholder-item', animation: animationClass })}>
                  <div class=${theme.classes({ variant: 'placeholder-avatar', animation: animationClass })}></div>
                  <div class=${theme.classes({ variant: 'placeholder-text', animation: animationClass })}></div>
                </div>
              `
              )}
            </div>
          `;
        case 'chart':
          return html`
            <div class=${theme.classes({ variant: 'placeholder-chart', animation: animationClass })}></div>
          `;
        case 'code':
          return html`
            <div class=${theme.classes({ variant: 'placeholder-code' })}>
              ${renderLines()}
            </div>
          `;
        case 'image':
          return html`
            <div class=${theme.classes({ variant: 'placeholder-image', animation: animationClass })}></div>
          `;
        default:
          return html`
            <div class=${theme.classes({ variant: 'placeholder-text' })}>
              ${renderLines()}
            </div>
          `;
      }
    };

    return html`
      <div
        class=${theme.classes({ variant: 'placeholder-wrapper', subVariant: placeholderProps.variant })}
        role="status"
        aria-label=${placeholderProps.ariaLabel ?? t('placeholder.loading')}
        aria-describedby=${placeholderProps.ariaDescribedBy ?? ''}
        aria-busy="true"
        @focus=${() => emit('focus', true)}
        @blur=${() => emit('focus', false)}
        @mouseenter=${() => emit('hover', true)}
        @mouseleave=${() => emit('hover', false)}
      >
        ${placeholderProps.title ? html`<div class=${theme.classes({ variant: 'placeholder-title', animation: animationClass })}>${placeholderProps.title}</div>` : nothing}
        ${placeholderProps.description ? html`<div class=${theme.classes({ variant: 'placeholder-description' })}>${placeholderProps.description}</div>` : nothing}
        ${renderVariant()}
        ${
          placeholderProps.action
            ? html`
          <sg-action
            variant=${placeholderProps.action.variant}
            size="sm"
            @click=${() => emit('action')}
          >
            ${placeholderProps.action.label}
          </sg-action>
        `
            : nothing
        }
      </div>
    `;
  },
});
