import { signal } from '@preact/signals';
import { css, html, LitElement } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { classMap } from 'lit/directives/class-map.js';

@customElement('sg-button')
export class Button extends LitElement {
  static override styles = css`
    :host {
      display: inline-flex;
    }
    button {
      @apply inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2
             font-medium transition-colors focus-visible:outline-none
             focus-visible:ring-2 focus-visible:ring-offset-2
             disabled:opacity-50 disabled:cursor-not-allowed;
    }
    .primary {
      @apply bg-blue-600 text-white hover:bg-blue-700 focus-visible:ring-blue-500;
    }
    .secondary {
      @apply bg-gray-100 text-gray-900 hover:bg-gray-200 focus-visible:ring-gray-500 dark:bg-gray-800 dark:text-gray-100 dark:hover:bg-gray-700;
    }
    .ghost {
      @apply bg-transparent hover:bg-gray-100 focus-visible:ring-gray-500 dark:hover:bg-gray-800;
    }
    .danger {
      @apply bg-red-600 text-white hover:bg-red-700 focus-visible:ring-red-500;
    }
    .loading {
      @apply relative pr-8;
    }
    .spinner {
      @apply absolute right-3 h-4 w-4 animate-spin text-current;
    }
    .sm {
      @apply px-3 py-1.5 text-sm gap-1.5;
    }
    .lg {
      @apply px-6 py-3 text-lg gap-2.5;
    }
  `;

  @property({ type: String }) variant: 'primary' | 'secondary' | 'ghost' | 'danger' = 'primary';
  @property({ type: String }) size: 'sm' | 'md' | 'lg' = 'md';
  @property({ type: Boolean }) disabled = false;
  @property({ type: Boolean }) loading = false;
  @property({ type: String }) type: 'button' | 'submit' | 'reset' = 'button';
  private _pressed = signal(false);

  override render() {
    const classes = {
      [this.variant]: true,
      [this.size]: true,
      loading: this.loading,
    };

    return html`
      <button
        type=${this.type}
        class=${classMap(classes)}
        ?disabled=${this.disabled || this.loading}
        @mousedown=${() => (this._pressed.value = true)}
        @mouseup=${() => (this._pressed.value = false)}
        @mouseleave=${() => (this._pressed.value = false)}
        @click=${(e: Event) => this.dispatchEvent(new CustomEvent('sg-click', { detail: e, composed: true }))}
      >
        ${
          this.loading
            ? html`<svg class="spinner" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" stroke="currentColor" stroke-width="3" fill="none" stroke-dasharray="30 60" stroke-linecap="round"/></svg>`
            : html`<slot></slot>`
        }
      </button>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'sg-button': Button;
  }
}
