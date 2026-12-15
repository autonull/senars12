import { signal } from '@preact/signals';
import { css, html, LitElement } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { classMap } from 'lit/directives/class-map.js';

@customElement('sg-input')
export class Input extends LitElement {
  static override styles = css`
    :host {
      display: inline-flex;
      flex-direction: column;
      gap: 0.375rem;
      width: 100%;
    }
    .input-wrapper {
      @apply relative flex items-center;
    }
    input,
    textarea {
      @apply w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800
             px-3 py-2 text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-500
             transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500
             focus-visible:border-transparent disabled:opacity-50 disabled:cursor-not-allowed;
    }
    input:not([type="checkbox"]):not([type="radio"]),
    textarea {
      @apply appearance-none;
    }
    .input-wrapper:has(input:focus-visible),
    .input-wrapper:has(textarea:focus-visible) {
      @apply z-10;
    }
    label {
      @apply text-sm font-medium text-gray-700 dark:text-gray-300;
    }
    .error-message {
      @apply text-sm text-red-600 dark:text-red-400;
    }
    .hint {
      @apply text-sm text-gray-500 dark:text-gray-400;
    }
    .icon {
      @apply absolute inset-y-0 flex items-center pointer-events-none text-gray-400 dark:text-gray-500;
    }
    .icon-left {
      @apply left-3;
      padding-left: 2.5rem;
    }
    .icon-right {
      @apply right-3;
      padding-right: 2.5rem;
    }
    textarea {
      @apply resize-y min-h-[80px];
    }
  `;

  @property({ type: String }) label = '';
  @property({ type: String }) placeholder = '';
  @property({ type: String }) type:
    | 'text'
    | 'password'
    | 'email'
    | 'number'
    | 'search'
    | 'url'
    | 'textarea' = 'text';
  @property({ type: String }) value = '';
  @property({ type: Boolean }) disabled = false;
  @property({ type: Boolean }) required = false;
  @property({ type: String }) error = '';
  @property({ type: String }) hint = '';
  @property({ type: String }) name = '';
  @property({ type: String }) autocomplete = 'off';
  @property({ type: String }) iconLeft = '';
  @property({ type: String }) iconRight = '';
  @property({ type: Number }) minlength = 0;
  @property({ type: Number }) maxlength = 0;
  @property({ type: String }) pattern = '';
  @state() private _focused = false;
  private _value = signal('');

  override willUpdate(changed: Map<string, unknown>) {
    if (changed.has('value') && this._value.value !== this.value) {
      this._value.value = this.value;
    }
  }

  private handleInput(e: Event) {
    const target = e.target as HTMLInputElement | HTMLTextAreaElement;
    this._value.value = target.value;
    this.dispatchEvent(
      new CustomEvent('sg-change', { detail: { value: target.value }, composed: true })
    );
  }

  private handleBlur() {
    this._focused = false;
    this.dispatchEvent(new CustomEvent('sg-blur', { composed: true }));
  }

  private handleFocus() {
    this._focused = true;
    this.dispatchEvent(new CustomEvent('sg-focus', { composed: true }));
  }

  override render() {
    const hasError = !!this.error;
    const wrapperClasses = {
      'input-wrapper': true,
      'focus-within': this._focused,
    };

    return html`
      ${this.label ? html`<label for=${this.name}>${this.label}${this.required ? html`<span class="text-red-500" aria-hidden="true">*</span>` : ''}</label>` : ''}
      <div class=${classMap(wrapperClasses)}>
        ${this.iconLeft ? html`<span class="icon icon-left" aria-hidden="true">${this.iconLeft}</span>` : ''}
        ${
          this.type === 'textarea'
            ? html`<textarea
              id=${this.name}
              name=${this.name}
              .value=${this._value.value}
              placeholder=${this.placeholder}
              ?disabled=${this.disabled}
              ?required=${this.required}
              autocomplete=${this.autocomplete}
              minlength=${this.minlength || undefined}
              maxlength=${this.maxlength || undefined}
              pattern=${this.pattern || undefined}
              aria-invalid=${hasError}
              aria-describedby=${hasError ? `${this.name}-error` : this.hint ? `${this.name}-hint` : undefined}
              @input=${this.handleInput}
              @blur=${this.handleBlur}
              @focus=${this.handleFocus}
            ></textarea>`
            : html`<input
              type=${this.type}
              id=${this.name}
              name=${this.name}
              .value=${this._value.value}
              placeholder=${this.placeholder}
              ?disabled=${this.disabled}
              ?required=${this.required}
              autocomplete=${this.autocomplete}
              minlength=${this.minlength || undefined}
              maxlength=${this.maxlength || undefined}
              pattern=${this.pattern || undefined}
              aria-invalid=${hasError}
              aria-describedby=${hasError ? `${this.name}-error` : this.hint ? `${this.name}-hint` : undefined}
              @input=${this.handleInput}
              @blur=${this.handleBlur}
              @focus=${this.handleFocus}
            />`
        }
        ${this.iconRight ? html`<span class="icon icon-right" aria-hidden="true">${this.iconRight}</span>` : ''}
      </div>
      ${hasError ? html`<p id=${`${this.name}-error`} class="error-message" role="alert">${this.error}</p>` : ''}
      ${!hasError && this.hint ? html`<p id=${`${this.name}-hint`} class="hint">${this.hint}</p>` : ''}
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'sg-input': Input;
  }
}
