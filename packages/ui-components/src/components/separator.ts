import { z } from 'zod';
import { AccessibilizingCapability } from '../capabilities/accessibilizing.js';
import { AIEnablingCapability } from '../capabilities/ai-enabling.js';
import { DataDrivenCapability } from '../capabilities/data-driven.js';
import { LayoutingCapability } from '../capabilities/layouting.js';
import { SchemaCapability } from '../capabilities/schema.js';
import { ThemingCapability } from '../capabilities/theming.js';
import { composeComponent, defineSpec } from '../core/component.js';
import type { Component, Spec } from '../core/types.js';
import { html, nothing } from '../core/types.js';

export const separatorPropsSchema = z.object({
  orientation: z.enum(['horizontal', 'vertical']).default('horizontal'),
  variant: z.enum(['solid', 'dashed', 'dotted', 'gradient', 'spaced']).default('solid'),
  thickness: z.enum(['hairline', 'thin', 'medium', 'thick']).default('thin'),
  length: z.enum(['full', 'content', 'half', 'quarter']).default('full'),
  decorative: z.boolean().default(true),
  ariaLabel: z.string().optional(),
  ariaOrientation: z.enum(['horizontal', 'vertical']).optional(),
});

export const separatorStateSchema = z.object({
  focused: z.boolean().default(false),
});

export const separatorEventsSchema = z.object({
  focus: z.boolean(),
  keyDown: z.custom<KeyboardEvent>(
    (value) => typeof KeyboardEvent !== 'undefined' && value instanceof KeyboardEvent
  ),
});

export const separatorSpec = defineSpec({
  props: separatorPropsSchema,
  state: separatorStateSchema,
  events: separatorEventsSchema,
  derived: {
    isHorizontal: (props: any) => props.orientation === 'horizontal',
    isDecorative: (props: any) => props.decorative,
  },
});

export type SeparatorProps = z.infer<typeof separatorPropsSchema>;
export type SeparatorState = z.infer<typeof separatorStateSchema>;
export type SeparatorEvents = z.infer<typeof separatorEventsSchema>;

export const SeparatorComponent = composeComponent({
  name: 'separator',
  version: '1.0.0',
  spec: separatorSpec,
  capabilities: {
    theming: ThemingCapability,
    layouting: LayoutingCapability,
    accessibilizing: AccessibilizingCapability,
    'data-driven': DataDrivenCapability,
    schema: SchemaCapability,
    'ai-enabling': AIEnablingCapability,
  },
  defaults: {
    theming: { variant: 'solid', thickness: 'thin' },
    layouting: { orientation: 'horizontal' },
    'ai-enabling': { copilot: false, hints: true, explain: true },
  },
  ai: {
    purpose: 'Visual or semantic divider between content sections',
    variants: ['solid', 'dashed', 'dotted', 'gradient', 'spaced'],
    patterns: [
      'Use horizontal for section breaks',
      'Use vertical for inline separation',
      'Use spaced variant with label for major sections',
      'Mark as decorative when purely visual',
    ],
    antiPatterns: [
      'Do not use as layout grid lines',
      'Do not use for interactive elements',
      'Do not nest separators',
    ],
    related: ['divider', 'hr', 'spacer'],
    complexity: 'simple',
    performance: { memoize: true, virtualize: false, lazyLoad: false, bundleSize: 'small' },
    accessibility: {
      roles: ['separator'],
      ariaAttributes: ['label', 'orientation', 'valuenow', 'valuemin', 'valuemax'],
      keyboardSupport: false,
      screenReaderSupport: true,
    },
  },
  render: ({ props, state, emit, theme, t, ai }) => {
    const separatorProps = props as SeparatorProps;
    return html`
    <hr
      class=${theme.classes({
        variant: 'separator',
        orientation: separatorProps.orientation,
        subVariant: separatorProps.variant,
        thickness: separatorProps.thickness,
        length: separatorProps.length,
      })}
      role=${separatorProps.decorative ? 'none' : 'separator'}
      aria-label=${separatorProps.decorative ? undefined : (separatorProps.ariaLabel ?? t('separator.divider'))}
      aria-orientation=${separatorProps.decorative ? undefined : (separatorProps.ariaOrientation ?? separatorProps.orientation)}
      aria-valuenow=${separatorProps.decorative ? undefined : 0}
      aria-valuemin=${separatorProps.decorative ? undefined : 0}
      aria-valuemax=${separatorProps.decorative ? undefined : 100}
      @focus=${() => emit('focus', true)}
      @blur=${() => emit('focus', false)}
      @keydown=${(e: KeyboardEvent) => emit('keyDown', e)}
    />
  `;
  },
});
