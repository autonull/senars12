import { z } from 'zod';
import { AccessibilizingCapability } from '../capabilities/accessibilizing.js';
import { AIEnablingCapability } from '../capabilities/ai-enabling.js';
import { DataDrivenCapability } from '../capabilities/data-driven.js';
import { InteractiveCapability } from '../capabilities/interactive.js';
import { SchemaCapability } from '../capabilities/schema.js';
import { ThemingCapability } from '../capabilities/theming.js';
import { composeComponent, defineSpec } from '../core/component.js';
import type { Component, Spec } from '../core/types.js';
import { html, nothing } from '../core/types.js';

export const fieldPropsSchema = z.object({
  type: z
    .enum(['text', 'email', 'password', 'number', 'tel', 'url', 'search', 'textarea', 'select'])
    .default('text'),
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
  options: z
    .array(z.object({ value: z.string(), label: z.string(), disabled: z.boolean().optional() }))
    .optional(),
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
  keyDown: z.custom<KeyboardEvent>(
    (value) => typeof KeyboardEvent !== 'undefined' && value instanceof KeyboardEvent
  ),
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
    schema: SchemaCapability,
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
    accessibility: {
      roles: ['textbox', 'combobox', 'searchbox'],
      ariaAttributes: ['label', 'describedby', 'required', 'invalid', 'readonly', 'disabled'],
      keyboardSupport: true,
      screenReaderSupport: true,
    },
  },
  render: ({ props, state, emit, theme, t, ai }) => {
    const fieldProps = props as z.infer<typeof fieldPropsSchema>;
    const fieldState = state as z.infer<typeof fieldStateSchema>;
    const inputId = fieldProps.id ?? `sg-field-${Math.random().toString(36).slice(2, 9)}`;
    const errorId = fieldProps.error ? `${inputId}-error` : undefined;
    const hintId = fieldProps.hint ? `${inputId}-hint` : undefined;
    const describedBy = [errorId, hintId].filter(Boolean).join(' ') || undefined;

    const renderInput = () => {
      if (fieldProps.type === 'textarea') {
        return html`
          <textarea
            class=${theme.classes({ variant: 'field', size: fieldProps.size, error: fieldState.isInvalid, disabled: fieldState.isDisabled })}
            id=${inputId}
            ?disabled=${fieldState.isDisabled}
            ?readonly=${fieldProps.readonly}
            ?required=${fieldProps.required}
            placeholder=${fieldProps.placeholder ?? ''}
            .value=${fieldState.value}
            @input=${(e: Event) => emit('input', (e.target as HTMLTextAreaElement).value)}
            @change=${(e: Event) => emit('change', (e.target as HTMLTextAreaElement).value)}
            @focus=${() => emit('focus', true)}
            @blur=${() => emit('focus', false)}
            @mouseenter=${() => emit('hover', true)}
            @mouseleave=${() => emit('hover', false)}
            @keydown=${(e: KeyboardEvent) => emit('keyDown', e)}
            aria-invalid=${fieldState.isInvalid}
            aria-describedby=${describedBy ?? ''}
            aria-label=${fieldProps.ariaLabel ?? ''}
            rows=${fieldProps.rows}
            cols=${fieldProps.cols ?? ''}
            minlength=${fieldProps.minLength ?? ''}
            maxlength=${fieldProps.maxLength ?? ''}
          ></textarea>
        `;
      }

      if (fieldProps.type === 'select') {
        return html`
          <select
            class=${theme.classes({ variant: 'field', size: fieldProps.size, error: fieldState.isInvalid, disabled: fieldState.isDisabled })}
            id=${inputId}
            ?disabled=${fieldState.isDisabled}
            ?required=${fieldProps.required}
            ?multiple=${fieldProps.multiple}
            .value=${fieldState.value}
            @input=${(e: Event) => emit('input', (e.target as HTMLSelectElement).value)}
            @change=${(e: Event) => emit('change', (e.target as HTMLSelectElement).value)}
            @focus=${() => emit('focus', true)}
            @blur=${() => emit('focus', false)}
            @mouseenter=${() => emit('hover', true)}
            @mouseleave=${() => emit('hover', false)}
            @keydown=${(e: KeyboardEvent) => emit('keyDown', e)}
            aria-invalid=${fieldState.isInvalid}
            aria-describedby=${describedBy ?? ''}
            aria-label=${fieldProps.ariaLabel ?? ''}
            name=${fieldProps.name ?? ''}
          >
            ${fieldProps.placeholder ? html`<option value="" disabled selected>${fieldProps.placeholder}</option>` : nothing}
            ${
              fieldProps.options?.map(
                (opt) => html`
              <option value=${opt.value} ?disabled=${opt.disabled}>${opt.label}</option>
            `
              ) ?? nothing
            }
          </select>
        `;
      }

      return html`
        <input
          class=${theme.classes({ variant: 'field', size: fieldProps.size, error: fieldState.isInvalid, disabled: fieldState.isDisabled })}
          type=${fieldProps.type}
          id=${inputId}
          ?disabled=${fieldState.isDisabled}
          ?readonly=${fieldProps.readonly}
          ?required=${fieldProps.required}
          placeholder=${fieldProps.placeholder ?? ''}
          .value=${fieldState.value}
          @input=${(e: Event) => emit('input', (e.target as HTMLInputElement).value)}
          @change=${(e: Event) => emit('change', (e.target as HTMLInputElement).value)}
          @focus=${() => emit('focus', true)}
          @blur=${() => emit('focus', false)}
          @mouseenter=${() => emit('hover', true)}
          @mouseleave=${() => emit('hover', false)}
          @keydown=${(e: KeyboardEvent) => emit('keyDown', e)}
          aria-invalid=${fieldState.isInvalid}
          aria-describedby=${describedBy ?? ''}
          aria-label=${fieldProps.ariaLabel ?? ''}
          name=${fieldProps.name ?? ''}
          autocomplete=${fieldProps.autocomplete ?? ''}
          min=${fieldProps.min ?? ''}
          max=${fieldProps.max ?? ''}
          step=${fieldProps.step ?? ''}
          pattern=${fieldProps.pattern ?? ''}
          minlength=${fieldProps.minLength ?? ''}
          maxlength=${fieldProps.maxLength ?? ''}
        />
      `;
    };

    return html`
      <div class=${theme.classes({ variant: 'field-wrapper', size: fieldProps.size })}>
        ${
          fieldProps.label
            ? html`
          <label class=${theme.classes({ variant: 'field-label' })} for=${inputId}>
            ${fieldProps.label}
            ${fieldProps.required ? html`<span class=${theme.classes({ variant: 'field-required' })} aria-hidden="true">*</span>` : nothing}
          </label>
        `
            : nothing
        }
        <div class=${theme.classes({ variant: 'field-input-wrapper' })}>
          ${
            fieldProps.icon && fieldProps.iconPosition === 'start'
              ? html`
            <sg-glyph name=${fieldProps.icon} class=${theme.classes({ variant: 'field-icon' })} aria-hidden="true"></sg-glyph>
          `
              : nothing
          }
          ${renderInput()}
          ${
            fieldProps.icon && fieldProps.iconPosition === 'end'
              ? html`
            <sg-glyph name=${fieldProps.icon} class=${theme.classes({ variant: 'field-icon' })} aria-hidden="true"></sg-glyph>
          `
              : nothing
          }
        </div>
        ${
          fieldProps.error
            ? html`
          <div id=${errorId} class=${theme.classes({ variant: 'field-error' })} role="alert">
            <sg-glyph name="alert-circle" aria-hidden="true"></sg-glyph>
            <span>${fieldProps.error}</span>
          </div>
        `
            : nothing
        }
        ${
          fieldProps.hint && !fieldProps.error
            ? html`
          <div id=${hintId} class=${theme.classes({ variant: 'field-hint' })}>
            <sg-glyph name="info" aria-hidden="true"></sg-glyph>
            <span>${fieldProps.hint}</span>
          </div>
        `
            : nothing
        }
      </div>
    `;
  },
});
