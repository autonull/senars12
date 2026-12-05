import { z } from 'zod';
import { html, nothing } from '../core/types.js';
import type { Component, Spec } from '../core/types.js';
import { composeComponent, defineSpec } from '../core/component.js';
import { InteractiveCapability } from '../capabilities/interactive.js';
import { ThemingCapability } from '../capabilities/theming.js';
import { AnimatingCapability } from '../capabilities/animating.js';
import { AIEnablingCapability } from '../capabilities/ai-enabling.js';

export const chipPropsSchema = z.object({
  variant: z.enum(['default', 'outline', 'filled', 'ghost']).default('default'),
  size: z.enum(['xs', 'sm', 'md', 'lg']).default('md'),
  color: z.enum(['primary', 'secondary', 'success', 'warning', 'destructive', 'neutral']).default('primary'),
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
  click: z.instanceof(MouseEvent),
  dismiss: z.void(),
  select: z.boolean(),
  focus: z.boolean(),
  hover: z.boolean(),
  keyDown: z.instanceof(KeyboardEvent),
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
    accessibility: { roles: ['button', 'option'], ariaAttributes: ['pressed', 'selected', 'label', 'disabled'], keyboardSupport: true, screenReaderSupport: true },
  },
  render: ({ props, state, emit, theme, t, ai }) => html`
    ${props.dismissible ? html`
      <button
        class=${theme.classes({
          variant: 'chip',
          subVariant: props.variant,
          size: props.size,
          color: props.color,
          selected: props.selected,
          disabled: props.disabled,
          focused: state.focused,
          hovered: state.hovered,
        })}
        ?disabled=${props.disabled}
        aria-pressed=${props.ariaPressed ?? props.selected}
        aria-label=${props.ariaLabel ?? (props.dismissible ? t('chip.dismiss') : '')}
        @click=${(e: MouseEvent) => { if (!props.disabled) emit('dismiss'); }}
        @focus=${() => emit('focus', true)}
        @blur=${() => emit('focus', false)}
        @mouseenter=${() => emit('hover', true)}
        @mouseleave=${() => emit('hover', false)}
        @keydown=${(e: KeyboardEvent) => emit('keyDown', e)}
        type="button"
      >
        ${props.avatar ? html`<img src=${props.avatar} alt="" class=${theme.classes({ variant: 'chip-avatar' })} />` : nothing}
        ${props.icon && props.iconPosition === 'start' ? html`<sg-glyph name=${props.icon} class=${theme.classes({ variant: 'chip-icon' })} aria-hidden="true"></sg-glyph>` : nothing}
        <span class=${theme.classes({ variant: 'chip-label' })}>${props.label ?? ''}</span>
        ${props.icon && props.iconPosition === 'end' ? html`<sg-glyph name=${props.icon} class=${theme.classes({ variant: 'chip-icon' })} aria-hidden="true"></sg-glyph>` : nothing}
        ${props.count !== undefined && props.count > 0 ? html`<span class=${theme.classes({ variant: 'chip-count' })}>${props.count}</span>` : nothing}
        ${props.dismissible ? html`<sg-glyph name="x" class=${theme.classes({ variant: 'chip-dismiss' })} aria-hidden="true"></sg-glyph>` : nothing}
      </button>
    ` : html`
      <span
        class=${theme.classes({
          variant: 'chip',
          subVariant: props.variant,
          size: props.size,
          color: props.color,
          selected: props.selected,
          disabled: props.disabled,
          focused: state.focused,
          hovered: state.hovered,
        })}
        role=${props.selectable ? 'button' : undefined}
        tabindex=${props.selectable && !props.disabled ? 0 : -1}
        aria-pressed=${props.selectable ? (props.ariaPressed ?? props.selected) : undefined}
        aria-label=${props.ariaLabel ?? ''}
        @click=${(e: MouseEvent) => { if (!props.disabled && props.selectable) emit('select', !props.selected); else if (!props.disabled) emit('click', e); }}
        @focus=${() => emit('focus', true)}
        @blur=${() => emit('focus', false)}
        @mouseenter=${() => emit('hover', true)}
        @mouseleave=${() => emit('hover', false)}
        @keydown=${(e: KeyboardEvent) => { if (props.selectable && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); emit('select', !props.selected); } emit('keyDown', e); }}
      >
        ${props.avatar ? html`<img src=${props.avatar} alt="" class=${theme.classes({ variant: 'chip-avatar' })} />` : nothing}
        ${props.icon && props.iconPosition === 'start' ? html`<sg-glyph name=${props.icon} class=${theme.classes({ variant: 'chip-icon' })} aria-hidden="true"></sg-glyph>` : nothing}
        <span class=${theme.classes({ variant: 'chip-label' })}>${props.label ?? ''}</span>
        ${props.icon && props.iconPosition === 'end' ? html`<sg-glyph name=${props.icon} class=${theme.classes({ variant: 'chip-icon' })} aria-hidden="true"></sg-glyph>` : nothing}
        ${props.count !== undefined && props.count > 0 ? html`<span class=${theme.classes({ variant: 'chip-count' })}>${props.count}</span>` : nothing}
      </span>
    `}
  `,
});