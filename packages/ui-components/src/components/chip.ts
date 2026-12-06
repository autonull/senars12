import { z } from 'zod';
import { AIEnablingCapability } from '../capabilities/ai-enabling.js';
import { AnimatingCapability } from '../capabilities/animating.js';
import { DataDrivenCapability } from '../capabilities/data-driven.js';
import { InteractiveCapability } from '../capabilities/interactive.js';
import { SchemaCapability } from '../capabilities/schema.js';
import { ThemingCapability } from '../capabilities/theming.js';
import { composeComponent, defineSpec } from '../core/component.js';
import type { Component, Spec } from '../core/types.js';
import { html, nothing } from '../core/types.js';

export const chipPropsSchema = z.object({
  variant: z.enum(['default', 'outline', 'filled', 'ghost']).default('default'),
  size: z.enum(['xs', 'sm', 'md', 'lg']).default('md'),
  color: z
    .enum(['primary', 'secondary', 'success', 'warning', 'destructive', 'neutral'])
    .default('primary'),
  disabled: z.boolean().default(false),
  dismissible: z.boolean().default(false),
  selectable: z.boolean().default(false),
  selected: z.boolean().default(false),
  icon: z.string().optional(),
  iconPosition: z.enum(['start', 'end']).default('start'),
  avatar: z.string().optional(),
  label: z.string().optional(),
  count: z.number().optional(),
  ariaLabel: z.string().optional(),
  ariaPressed: z.boolean().optional(),
});

export const chipStateSchema = z.object({
  focused: z.boolean().default(false),
  hovered: z.boolean().default(false),
  pressed: z.boolean().default(false),
});

export const chipEventsSchema = z.object({
  click: z.custom<MouseEvent>(
    (value) => typeof MouseEvent !== 'undefined' && value instanceof MouseEvent
  ),
  dismiss: z.void(),
  select: z.boolean(),
  focus: z.boolean(),
  hover: z.boolean(),
  keyDown: z.custom<KeyboardEvent>(
    (value) => typeof KeyboardEvent !== 'undefined' && value instanceof KeyboardEvent
  ),
});

export const chipSpec = defineSpec({
  props: chipPropsSchema,
  state: chipStateSchema,
  events: chipEventsSchema,
  derived: {
    isDisabled: (state: any, props: any) => props.disabled,
    isSelected: (state: any, props: any) => props.selected,
    isDismissible: (props: any) => props.dismissible,
    isSelectable: (props: any) => props.selectable,
    hasIcon: (props: any) => !!props.icon,
    hasAvatar: (props: any) => !!props.avatar,
    hasCount: (props: any) => props.count !== undefined && props.count > 0,
    hasLabel: (props: any) => !!props.label,
  },
});

export type ChipProps = z.infer<typeof chipPropsSchema>;
export type ChipState = z.infer<typeof chipStateSchema>;
export type ChipEvents = z.infer<typeof chipEventsSchema>;

export const ChipComponent = composeComponent({
  name: 'chip',
  version: '1.0.0',
  spec: chipSpec,
  capabilities: {
    interactive: InteractiveCapability,
    theming: ThemingCapability,
    animating: AnimatingCapability,
    'data-driven': DataDrivenCapability,
    schema: SchemaCapability,
    'ai-enabling': AIEnablingCapability,
  },
  defaults: {
    interactive: { keyboard: true, drag: false },
    theming: { variant: 'default', size: 'md', color: 'primary' },
    animating: { press: 'spring', dismiss: 'fadeOut' },
    'ai-enabling': { copilot: false, hints: true, explain: true },
  },
  ai: {
    purpose: 'Represent a compact piece of information, action, or filter',
    variants: ['default', 'outline', 'filled', 'ghost'],
    patterns: [
      'Use for tags, filters, or status indicators',
      'Make dismissible for removable items',
      'Use selectable for toggle states',
      'Show counts for filter chips',
      'Use avatars for user/entity chips',
    ],
    antiPatterns: [
      'Do not use chips as primary buttons',
      'Do not nest interactive elements inside chips',
      'Do not use for long text content',
    ],
    related: ['tag', 'badge', 'filter', 'action'],
    complexity: 'simple',
    performance: { memoize: true, virtualize: false, lazyLoad: false, bundleSize: 'small' },
    accessibility: {
      roles: ['button', 'option'],
      ariaAttributes: ['pressed', 'selected', 'label', 'disabled'],
      keyboardSupport: true,
      screenReaderSupport: true,
    },
  },
  render: ({ props, state, emit, theme, t, ai }) => {
    const chipProps = props as ChipProps;
    const chipState = state as ChipState;
    return html`
    ${
      chipProps.dismissible
        ? html`
      <button
        class=${theme.classes({
          variant: 'chip',
          subVariant: chipProps.variant,
          size: chipProps.size,
          color: chipProps.color,
          selected: chipProps.selected,
          disabled: chipProps.disabled,
          focused: chipState.focused,
          hovered: chipState.hovered,
        })}
        ?disabled=${chipProps.disabled}
        aria-pressed=${chipProps.ariaPressed ?? chipProps.selected}
        aria-label=${chipProps.ariaLabel ?? (chipProps.dismissible ? t('chip.dismiss') : '')}
        @click=${(e: MouseEvent) => {
          if (!chipProps.disabled) emit('dismiss');
        }}
        @focus=${() => emit('focus', true)}
        @blur=${() => emit('focus', false)}
        @mouseenter=${() => emit('hover', true)}
        @mouseleave=${() => emit('hover', false)}
        @keydown=${(e: KeyboardEvent) => emit('keyDown', e)}
        type="button"
      >
        ${chipProps.avatar ? html`<img src=${chipProps.avatar} alt="" class=${theme.classes({ variant: 'chip-avatar' })} />` : nothing}
        ${chipProps.icon && chipProps.iconPosition === 'start' ? html`<sg-glyph name=${chipProps.icon} class=${theme.classes({ variant: 'chip-icon' })} aria-hidden="true"></sg-glyph>` : nothing}
        <span class=${theme.classes({ variant: 'chip-label' })}>${chipProps.label ?? ''}</span>
        ${chipProps.icon && chipProps.iconPosition === 'end' ? html`<sg-glyph name=${chipProps.icon} class=${theme.classes({ variant: 'chip-icon' })} aria-hidden="true"></sg-glyph>` : nothing}
        ${chipProps.count !== undefined && chipProps.count > 0 ? html`<span class=${theme.classes({ variant: 'chip-count' })}>${chipProps.count}</span>` : nothing}
        ${chipProps.dismissible ? html`<sg-glyph name="x" class=${theme.classes({ variant: 'chip-dismiss' })} aria-hidden="true"></sg-glyph>` : nothing}
      </button>
    `
        : html`
      <span
        class=${theme.classes({
          variant: 'chip',
          subVariant: chipProps.variant,
          size: chipProps.size,
          color: chipProps.color,
          selected: chipProps.selected,
          disabled: chipProps.disabled,
          focused: chipState.focused,
          hovered: chipState.hovered,
        })}
        role=${chipProps.selectable ? 'button' : undefined}
        tabindex=${chipProps.selectable && !chipProps.disabled ? 0 : -1}
        aria-pressed=${chipProps.selectable ? (chipProps.ariaPressed ?? chipProps.selected) : undefined}
        aria-label=${chipProps.ariaLabel ?? ''}
        @click=${(e: MouseEvent) => {
          if (!chipProps.disabled && chipProps.selectable) emit('select', !chipProps.selected);
          else if (!chipProps.disabled) emit('click', e);
        }}
        @focus=${() => emit('focus', true)}
        @blur=${() => emit('focus', false)}
        @mouseenter=${() => emit('hover', true)}
        @mouseleave=${() => emit('hover', false)}
        @keydown=${(e: KeyboardEvent) => {
          if (chipProps.selectable && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            emit('select', !chipProps.selected);
          }
          emit('keyDown', e);
        }}
      >
        ${chipProps.avatar ? html`<img src=${chipProps.avatar} alt="" class=${theme.classes({ variant: 'chip-avatar' })} />` : nothing}
        ${chipProps.icon && chipProps.iconPosition === 'start' ? html`<sg-glyph name=${chipProps.icon} class=${theme.classes({ variant: 'chip-icon' })} aria-hidden="true"></sg-glyph>` : nothing}
        <span class=${theme.classes({ variant: 'chip-label' })}>${chipProps.label ?? ''}</span>
        ${chipProps.icon && chipProps.iconPosition === 'end' ? html`<sg-glyph name=${chipProps.icon} class=${theme.classes({ variant: 'chip-icon' })} aria-hidden="true"></sg-glyph>` : nothing}
        ${chipProps.count !== undefined && chipProps.count > 0 ? html`<span class=${theme.classes({ variant: 'chip-count' })}>${chipProps.count}</span>` : nothing}
      </span>
    `
    }
  `;
  },
});
