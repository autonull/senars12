import { css, html, LitElement } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { classMap } from 'lit/directives/class-map.js';

@customElement('sg-spinner')
export class Spinner extends LitElement {
  static override styles = css`
    :host {
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }
    .spinner {
      @apply animate-spin text-current;
    }
    .spinner-circle {
      @apply stroke-current;
    }
    .sm {
      @apply w-4 h-4;
    }
    .md {
      @apply w-6 h-6;
    }
    .lg {
      @apply w-8 h-8;
    }
    .xl {
      @apply w-12 h-12;
    }
    .overlay {
      @apply fixed inset-0 z-50 flex items-center justify-center bg-black/30 backdrop-blur-sm;
    }
  `;

  @property({ type: String }) size: 'sm' | 'md' | 'lg' | 'xl' = 'md';
  @property({ type: Boolean }) overlay = false;
  @property({ type: String }) label = 'Loading';
  @property({ type: String }) color = 'currentColor';

  override render() {
    const spinnerClasses = {
      spinner: true,
      [this.size]: true,
    };

    const svg = html`
      <svg
        class=${classMap(spinnerClasses)}
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        role="status"
      >
        <circle
          class="spinner-circle"
          cx="12"
          cy="12"
          r="10"
          stroke="currentColor"
          stroke-width="3"
          stroke-dasharray="30 60"
          stroke-linecap="round"
          style="color: ${this.color}"
        />
      </svg>
      <span class="sr-only">${this.label}</span>
    `;

    if (this.overlay) {
      return html`<div class="overlay" role="status" aria-live="polite" aria-label=${this.label}>${svg}</div>`;
    }

    return svg;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'sg-spinner': Spinner;
  }
}
