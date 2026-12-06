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

export const tokenPropsSchema = z.object({
  category: z
    .enum(['color', 'spacing', 'typography', 'radius', 'shadow', 'z-index', 'transition', 'mixed'])
    .default('color'),
  name: z.string().default(''),
  value: z.string().default(''),
  prefix: z.string().default('--sg'),
  format: z.enum(['css-var', 'json', 'scss', 'tailwind', 'raw']).default('css-var'),
  variant: z.enum(['inline', 'block', 'chip', 'list']).default('inline'),
  copyable: z.boolean().default(false),
  showValue: z.boolean().default(true),
  ariaLabel: z.string().optional(),
});

export const tokenStateSchema = z.object({
  copied: z.boolean().default(false),
  focused: z.boolean().default(false),
  hovered: z.boolean().default(false),
});

export const tokenEventsSchema = z.object({
  copy: z.string(),
  focus: z.boolean(),
  hover: z.boolean(),
  click: z.custom<MouseEvent>(
    (value) => typeof MouseEvent !== 'undefined' && value instanceof MouseEvent
  ),
});

export const tokenSpec = defineSpec({
  props: tokenPropsSchema,
  state: tokenStateSchema,
  events: tokenEventsSchema,
  derived: {
    cssName: (props: any) => `${props.prefix}-${props.name}`.replace(/--+/g, '--'),
    isEmpty: (props: any) => !props.name && !props.value,
    displayValue: (props: any) =>
      props.format === 'css-var' && props.value
        ? `var(${`${props.prefix}-${props.name}`.replace(/--+/g, '--')})`
        : props.value,
  },
});

export type TokenProps = z.infer<typeof tokenPropsSchema>;
export type TokenState = z.infer<typeof tokenStateSchema>;
export type TokenEvents = z.infer<typeof tokenEventsSchema>;

function formatToken(props: TokenProps): string {
  const cssName = `${props.prefix}-${props.name}`.replace(/--+/g, '--');
  switch (props.format) {
    case 'json':
      return JSON.stringify({ [cssName]: props.value });
    case 'scss':
      return `$${props.name.replace(/-/g, '_')}: ${props.value};`;
    case 'tailwind':
      return `theme('${props.category}.${props.name}')`;
    case 'raw':
      return props.value;
    default:
      return props.value ? `var(${cssName})` : cssName;
  }
}

export const TokenComponent = composeComponent({
  name: 'token',
  version: '1.0.0',
  spec: tokenSpec,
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
    theming: { variant: 'token' },
    layouting: { inline: true },
    'ai-enabling': { copilot: false, hints: true, explain: true },
  },
  ai: {
    purpose: 'Display a design token name and value for documentation and inspection',
    variants: ['inline', 'block', 'chip', 'list'],
    patterns: [
      'Use css-var format for live design system values',
      'Use json/scss/tailwind formats for copy-paste snippets',
      'Make copyable for developer ergonomics',
      'Group by category for token galleries',
    ],
    antiPatterns: [
      'Do not edit tokens inline in production docs',
      'Do not render raw token values without names',
      'Do not use for user-facing content',
    ],
    related: ['swatch', 'token-list', 'theme-inspector', 'code'],
    complexity: 'simple',
    performance: { memoize: true, virtualize: false, lazyLoad: false, bundleSize: 'small' },
    accessibility: {
      roles: ['figure', 'code'],
      ariaAttributes: ['label', 'describedby'],
      keyboardSupport: true,
      screenReaderSupport: true,
    },
  },
  render: ({ props, state, emit, theme, t, ai }) => {
    const tokenProps = props as TokenProps;
    const tokenState = state as TokenState;
    const formatted = formatToken(tokenProps);
    const copyLabel = tokenState.copied ? t('token.copied') : t('token.copy');
    return html`
      <span
        class=${theme.classes({ variant: 'token', subVariant: tokenProps.variant, category: tokenProps.category, copied: tokenState.copied })}
        role="figure"
        aria-label=${tokenProps.ariaLabel ?? t('token.label', { name: tokenProps.name })}
        @focus=${() => emit('focus', true)}
        @blur=${() => emit('focus', false)}
        @mouseenter=${() => emit('hover', true)}
        @mouseleave=${() => emit('hover', false)}
        @click=${() => emit('click', undefined)}
      >
        ${tokenProps.name ? html`<span class=${theme.classes({ variant: 'token-name' })}>${tokenProps.name}</span>` : nothing}
        ${tokenProps.showValue && tokenProps.value ? html`<span class=${theme.classes({ variant: 'token-value' })}>${tokenProps.value}</span>` : nothing}
        ${
          tokenProps.copyable
            ? html`
          <button
            class=${theme.classes({ variant: 'token-copy' })}
            type="button"
            aria-label=${copyLabel}
            @click=${() => emit('copy', formatted)}
          >${copyLabel}</button>
        `
            : html`<code class=${theme.classes({ variant: 'token-code' })}>${formatted}</code>`
        }
      </span>
    `;
  },
});
