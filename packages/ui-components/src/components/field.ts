import { z } from 'zod';
import { html, nothing } from '../core/types.js';
import type { Component, Spec } from '../core/types.js';
import { composeComponent, defineSpec } from '../core/component.js';
import { InteractiveCapability } from '../capabilities/interactive.js';
import { DataDrivenCapability } from '../capabilities/data-driven.js';
import { ThemingCapability } from '../capabilities/theming.js';
import { AccessibilizingCapability } from '../capabilities/accessibilizing.js';
import { AIEnablingCapability } from '../capabilities/ai-enabling.js';

export const fieldPropsSchema = z.object({
  type: z.enum(['text', 'email', 'password', 'number', 'tel', 'url', 'search', 'textarea', 'select']).default('text'),
  label: z.string().optional(),
  placeholder: z.string().optional(),
  value: z.string().default(''),
  defaultValue: z.string().optional(),
  disabled: z.boolean().default(false),
  readonly: z.boolean().default(false),
  required: z.boolean().default(false),
  error: z.string().optional(),
  hint: z.string().optional(),
  icon: z.string().optional(),
  iconPosition: z.enum(['start', 'end']).default('start'),
  size: z.enum(['xs', 'sm', 'md', 'lg']).default('md'),
  autocomplete: z.string().optional(),
  name: z.string().optional(),
  id: z.string().optional(),
  ariaLabel: z.string().optional(),
  ariaDescribedBy: z.string().optional(),
  min: z.string().optional(),
  max: z.string().optional(),
  step: z.string().optional(),
  pattern: z.string().optional(),
  maxLength: z.number().optional(),
  minLength: z.number().optional(),
  rows: z.number().default(3),
  cols: z.number().optional(),
  options: z.array(z.object({ value: z.string(), label: z.string(), disabled: z.boolean().optional() })).optional(),
  multiple: z.boolean().default(false),
});

export const fieldStateSchema = z.object({
  value: z.string().default(''),
  focused: z.boolean().default(false),
  hovered: z.boolean().default(false),
  dirty: z.boolean().default(false),
  valid: z.boolean().default(true),
});

export const fieldEventsSchema = z.object({
  change: z.string(),
  input: z.string(),
  focus: z.boolean(),
  blur: z.boolean(),
  hover: z.boolean(),
  keyDown: z.instanceof(KeyboardEvent),
  invalid: z.string(),
});

export const fieldSpec = defineSpec({
  props: fieldPropsSchema,
  state: fieldStateSchema,
  events: fieldEventsSchema,
  derived: {
    isDisabled: (state: any, props: any) => props.disabled || props.readonly,
    isInvalid: (state: any, props: any) => !state.valid || !!props.error,
    hasValue: (state: any) => state.value.length > 0,
    hasError: (state: any, props: any) => !!props.error || !state.valid,
    hasHint: (state: any, props: any) => !!props.hint || (!state.valid && props.error),
    showIcon: (props: any) => !!props.icon,
    isTextarea: (props: any) => props.type === 'textarea',
    isSelect: (props: any) => props.type === 'select',
  },
});

export type FieldProps = z.infer<typeof fieldPropsSchema>;
export type FieldState = z.infer<typeof fieldStateSchema>;
export type FieldEvents = z.infer<typeof fieldEventsSchema>;

export const FieldComponent = composeComponent({
  name: 'field',
  version: '1.0.0',
  spec: fieldSpec,
  capabilities: {
    interactive: InteractiveCapability,
    'data-driven': DataDrivenCapability,
    theming: ThemingCapability,
    accessibilizing: AccessibilizingCapability,
    'ai-enabling': AIEnablingCapability,
  },
  defaults: {
    interactive: { keyboard: true, drag: false },
    theming: { size: 'md' },
    'ai-enabling': { copilot: false, hints: true, explain: true },
  },
  ai: {
    purpose: 'Capture and validate user input',
    variants: ['text', 'email', 'password', 'number', 'tel', 'url', 'search', 'textarea', 'select'],
    patterns: [
      'Always associate with a label',
      'Show validation errors inline',
      'Use appropriate input types for mobile keyboards',
      'Provide helpful hints for complex fields',
      'Use autocomplete for better UX',
    ],
    antiPatterns: [
      'Do not use placeholder as a label replacement',
      'Do not disable fields without explanation',
      'Do not validate on every keystroke without debounce',
    ],
    related: ['field-group', 'form', 'select', 'textarea'],
    complexity: 'medium',
    performance: { memoize: true, virtualize: false, lazyLoad: false, bundleSize: 'small' },
    accessibility: { roles: ['textbox', 'combobox', 'searchbox'], ariaAttributes: ['label', 'describedby', 'required', 'invalid', 'readonly', 'disabled'], keyboardSupport: true, screenReaderSupport: true },
  },
  render: ({ props, state, emit, theme, t, ai }) => {
    const inputId = props.id ?? `sg-field-${Math.random().toString(36).slice(2, 9)}`;
    const errorId = props.error ? `${inputId}-error` : undefined;
    const hintId = props.hint ? `${inputId}-hint` : undefined;
    const describedBy = [errorId, hintId].filter(Boolean).join(' ') || undefined;

    const renderInput = () => {
      if (props.type === 'textarea') {
        return html`
          <textarea
            class=${theme.classes({ variant: 'field', size: props.size, error: state.isInvalid, disabled: state.isDisabled })}
            id=${inputId}
            ?disabled=${state.isDisabled}
            ?readonly=${props.readonly}
            ?required=${props.required}
            placeholder=${props.placeholder ?? ''}
            .value=${state.value}
            @input=${(e: Event) => emit('input', (e.target as HTMLTextAreaElement).value)}
            @change=${(e: Event) => emit('change', (e.target as HTMLTextAreaElement).value)}
            @focus=${() => emit('focus', true)}
            @blur=${() => emit('focus', false)}
            @mouseenter=${() => emit('hover', true)}
            @mouseleave=${() => emit('hover', false)}
            @keydown=${(e: KeyboardEvent) => emit('keyDown', e)}
            aria-invalid=${state.isInvalid}
            aria-describedby=${describedBy ?? ''}
            aria-label=${props.ariaLabel ?? ''}
            rows=${props.rows}
            cols=${props.cols ?? ''}
            minlength=${props.minLength ?? ''}
            maxlength=${props.maxLength ?? ''}
          ></textarea>
        `;
      }

      if (props.type === 'select') {
        return html`
          <select
            class=${theme.classes({ variant: 'field', size: props.size, error: state.isInvalid, disabled: state.isDisabled })}
            id=${inputId}
            ?disabled=${state.isDisabled}
            ?required=${props.required}
            ?multiple=${props.multiple}
            .value=${state.value}
            @input=${(e: Event) => emit('input', (e.target as HTMLSelectElement).value)}
            @change=${(e: Event) => emit('change', (e.target as HTMLSelectElement).value)}
            @focus=${() => emit('focus', true)}
            @blur=${() => emit('focus', false)}
            @mouseenter=${() => emit('hover', true)}
            @mouseleave=${() => emit('hover', false)}
            @keydown=${(e: KeyboardEvent) => emit('keyDown', e)}
            aria-invalid=${state.isInvalid}
            aria-describedby=${describedBy ?? ''}
            aria-label=${props.ariaLabel ?? ''}
            name=${props.name ?? ''}
          >
            ${props.placeholder ? html`<option value="" disabled selected>${props.placeholder}</option>` : nothing}
            ${props.options?.map((opt) => html`
              <option value=${opt.value} ?disabled=${opt.disabled}>${opt.label}</option>
            `) ?? nothing}
          </select>
        `;
      }

      return html`
        <input
          class=${theme.classes({ variant: 'field', size: props.size, error: state.isInvalid, disabled: state.isDisabled })}
          type=${props.type}
          id=${inputId}
          ?disabled=${state.isDisabled}
          ?readonly=${props.readonly}
          ?required=${props.required}
          placeholder=${props.placeholder ?? ''}
          .value=${state.value}
          @input=${(e: Event) => emit('input', (e.target as HTMLInputElement).value)}
          @change=${(e: Event) => emit('change', (e.target as HTMLInputElement).value)}
          @focus=${() => emit('focus', true)}
          @blur=${() => emit('focus', false)}
          @mouseenter=${() => emit('hover', true)}
          @mouseleave=${() => emit('hover', false)}
          @keydown=${(e: KeyboardEvent) => emit('keyDown', e)}
          aria-invalid=${state.isInvalid}
          aria-describedby=${describedBy ?? ''}
          aria-label=${props.ariaLabel ?? ''}
          name=${props.name ?? ''}
          autocomplete=${props.autocomplete ?? ''}
          min=${props.min ?? ''}
          max=${props.max ?? ''}
          step=${props.step ?? ''}
          pattern=${props.pattern ?? ''}
          minlength=${props.minLength ?? ''}
          maxlength=${props.maxLength ?? ''}
        />
      `;
    };

    return html`
      <div class=${theme.classes({ variant: 'field-wrapper', size: props.size })}>
        ${props.label ? html`
          <label class=${theme.classes({ variant: 'field-label' })} for=${inputId}>
            ${props.label}
            ${props.required ? html`<span class=${theme.classes({ variant: 'field-required' })} aria-hidden="true">*</span>` : nothing}
          </label>
        ` : nothing}
        <div class=${theme.classes({ variant: 'field-input-wrapper' })}>
          ${props.icon && props.iconPosition === 'start' ? html`
            <sg-glyph name=${props.icon} class=${theme.classes({ variant: 'field-icon' })} aria-hidden="true"></sg-glyph>
          ` : nothing}
          ${renderInput()}
          ${props.icon && props.iconPosition === 'end' ? html`
            <sg-glyph name=${props.icon} class=${theme.classes({ variant: 'field-icon' })} aria-hidden="true"></sg-glyph>
          ` : nothing}
        </div>
        ${props.error ? html`
          <div id=${errorId} class=${theme.classes({ variant: 'field-error' })} role="alert">
            <sg-glyph name="alert-circle" aria-hidden="true"></sg-glyph>
            <span>${props.error}</span>
          </div>
        ` : nothing}
        ${props.hint && !props.error ? html`
          <div id=${hintId} class=${theme.classes({ variant: 'field-hint' })}>
            <sg-glyph name="info" aria-hidden="true"></sg-glyph>
            <span>${props.hint}</span>
          </div>
        ` : nothing}
      </div>
    `;
  },
});