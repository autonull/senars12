import { z } from 'zod';
import { AccessibilizingCapability } from '../capabilities/accessibilizing.js';
import { AIEnablingCapability } from '../capabilities/ai-enabling.js';
import { DataDrivenCapability } from '../capabilities/data-driven.js';
import { InternationalizingCapability } from '../capabilities/internationalizing.js';
import { LayoutingCapability } from '../capabilities/layouting.js';
import { SchemaCapability } from '../capabilities/schema.js';
import { ThemingCapability } from '../capabilities/theming.js';
import { composeComponent, defineSpec } from '../core/component.js';
import type { Component, Spec } from '../core/types.js';
import { html, nothing } from '../core/types.js';

export const textPropsSchema = z.object({
  as: z
    .enum([
      'p',
      'span',
      'div',
      'h1',
      'h2',
      'h3',
      'h4',
      'h5',
      'h6',
      'label',
      'strong',
      'em',
      'small',
    ])
    .default('p'),
  variant: z.enum(['body', 'caption', 'heading', 'code', 'muted', 'lead']).default('body'),
  size: z.enum(['xs', 'sm', 'md', 'lg', 'xl', '2xl', '3xl', '4xl']).default('md'),
  weight: z.enum(['normal', 'medium', 'semibold', 'bold']).default('normal'),
  align: z.enum(['start', 'center', 'end', 'justify']).default('start'),
  truncate: z.boolean().default(false),
  clamp: z.number().int().positive().optional(),
  content: z.string().default(''),
  ariaLabel: z.string().optional(),
  ariaLive: z.enum(['polite', 'assertive', 'off']).optional(),
  ariaHidden: z.boolean().default(false),
});

export const textStateSchema = z.object({
  focused: z.boolean().default(false),
  hovered: z.boolean().default(false),
});

export const textEventsSchema = z.object({
  focus: z.boolean(),
  hover: z.boolean(),
  click: z.custom<MouseEvent>(
    (value) => typeof MouseEvent !== 'undefined' && value instanceof MouseEvent
  ),
});

export const textSpec = defineSpec({
  props: textPropsSchema,
  state: textStateSchema,
  events: textEventsSchema,
  derived: {
    isEmpty: (props: any) => !props.content,
    hasClamp: (props: any) => typeof props.clamp === 'number',
    headingLevel: (props: any) => (/^h[1-6]$/.test(props.as) ? parseInt(props.as.slice(1), 10) : 0),
  },
});

export type TextProps = z.infer<typeof textPropsSchema>;
export type TextState = z.infer<typeof textStateSchema>;
export type TextEvents = z.infer<typeof textEventsSchema>;

export const TextComponent = composeComponent({
  name: 'text',
  version: '1.0.0',
  spec: textSpec,
  capabilities: {
    theming: ThemingCapability,
    layouting: LayoutingCapability,
    internationalizing: InternationalizingCapability,
    accessibilizing: AccessibilizingCapability,
    'data-driven': DataDrivenCapability,
    schema: SchemaCapability,
    'ai-enabling': AIEnablingCapability,
  },
  defaults: {
    theming: { variant: 'body', size: 'md', weight: 'normal' },
    layouting: { align: 'start' },
    'ai-enabling': { copilot: false, hints: true, explain: true },
  },
  ai: {
    purpose: 'Display static or dynamic textual content with semantic styling',
    variants: ['body', 'caption', 'heading', 'code', 'muted', 'lead'],
    patterns: [
      'Use semantic heading levels for document structure',
      'Use caption for helper text and annotations',
      'Use code variant for inline code',
      'Use clamp to limit visible lines',
      'Prefer semantic elements (p, h1-h6) over generic divs',
    ],
    antiPatterns: [
      'Do not use heading levels to control font size alone',
      'Do not use truncated text without accessible label or title',
      'Do not nest multiple heading levels',
      'Do not use text for interactive actions (use action)',
    ],
    related: ['heading', 'paragraph', 'label', 'code', 'pre'],
    complexity: 'simple',
    performance: { memoize: true, virtualize: false, lazyLoad: false, bundleSize: 'small' },
    accessibility: {
      roles: ['heading', 'paragraph', 'code', 'text'],
      ariaAttributes: ['label', 'hidden', 'live', 'level'],
      keyboardSupport: false,
      screenReaderSupport: true,
    },
  },
  render: ({ props, state, emit, theme, t, ai }) => {
    const textProps = props as TextProps;
    const classes = [
      theme.classes({
        variant: 'text',
        subVariant: textProps.variant,
        size: textProps.size,
        weight: textProps.weight,
        align: textProps.align,
      }),
      textProps.truncate ? theme.classes({ variant: 'text-truncate' }) : '',
    ]
      .filter(Boolean)
      .join(' ');

    const ariaLabel = textProps.ariaHidden ? undefined : (textProps.ariaLabel ?? undefined);
    const ariaLive = textProps.ariaHidden ? undefined : textProps.ariaLive;
    const ariaHidden = textProps.ariaHidden || undefined;
    const style = textProps.clamp
      ? `--text-clamp: ${textProps.clamp}; display: -webkit-box; -webkit-line-clamp: ${textProps.clamp}; -webkit-box-orient: vertical; overflow: hidden;`
      : undefined;

    switch (textProps.as) {
      case 'span':
        return html`<span class=${classes} aria-label=${ariaLabel} aria-hidden=${ariaHidden} aria-live=${ariaLive} style=${style} @click=${() => emit('click', undefined)} @mouseenter=${() => emit('hover', true)} @mouseleave=${() => emit('hover', false)}>${textProps.content}</span>`;
      case 'div':
        return html`<div class=${classes} aria-label=${ariaLabel} aria-hidden=${ariaHidden} aria-live=${ariaLive} style=${style} @click=${() => emit('click', undefined)} @mouseenter=${() => emit('hover', true)} @mouseleave=${() => emit('hover', false)}>${textProps.content}</div>`;
      case 'h1':
        return html`<h1 class=${classes} aria-label=${ariaLabel} aria-hidden=${ariaHidden} aria-live=${ariaLive} style=${style}>${textProps.content}</h1>`;
      case 'h2':
        return html`<h2 class=${classes} aria-label=${ariaLabel} aria-hidden=${ariaHidden} aria-live=${ariaLive} style=${style}>${textProps.content}</h2>`;
      case 'h3':
        return html`<h3 class=${classes} aria-label=${ariaLabel} aria-hidden=${ariaHidden} aria-live=${ariaLive} style=${style}>${textProps.content}</h3>`;
      case 'h4':
        return html`<h4 class=${classes} aria-label=${ariaLabel} aria-hidden=${ariaHidden} aria-live=${ariaLive} style=${style}>${textProps.content}</h4>`;
      case 'h5':
        return html`<h5 class=${classes} aria-label=${ariaLabel} aria-hidden=${ariaHidden} aria-live=${ariaLive} style=${style}>${textProps.content}</h5>`;
      case 'h6':
        return html`<h6 class=${classes} aria-label=${ariaLabel} aria-hidden=${ariaHidden} aria-live=${ariaLive} style=${style}>${textProps.content}</h6>`;
      case 'label':
        return html`<label class=${classes} aria-label=${ariaLabel} aria-hidden=${ariaHidden} aria-live=${ariaLive} style=${style}>${textProps.content}</label>`;
      case 'strong':
        return html`<strong class=${classes} aria-label=${ariaLabel} aria-hidden=${ariaHidden} aria-live=${ariaLive} style=${style}>${textProps.content}</strong>`;
      case 'em':
        return html`<em class=${classes} aria-label=${ariaLabel} aria-hidden=${ariaHidden} aria-live=${ariaLive} style=${style}>${textProps.content}</em>`;
      case 'small':
        return html`<small class=${classes} aria-label=${ariaLabel} aria-hidden=${ariaHidden} aria-live=${ariaLive} style=${style}>${textProps.content}</small>`;
      default:
        return html`<p class=${classes} aria-label=${ariaLabel} aria-hidden=${ariaHidden} aria-live=${ariaLive} style=${style}>${textProps.content}</p>`;
    }
  },
});
