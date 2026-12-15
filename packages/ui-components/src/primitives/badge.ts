import { css, html, LitElement } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { classMap } from 'lit/directives/class-map.js';

@customElement('sg-badge')
export class Badge extends LitElement {
  static override styles = css`
    :host {
      display: inline-flex;
      align-items: center;
    }
    .badge {
      @apply inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium;
    }
    .default {
      @apply bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300;
    }
    .primary {
      @apply bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300;
    }
    .success {
      @apply bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300;
    }
    .warning {
      @apply bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-300;
    }
    .danger {
      @apply bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300;
    }
    .info {
      @apply bg-cyan-100 text-cyan-800 dark:bg-cyan-900/30 dark:text-cyan-300;
    }
    .outline {
      @apply border border-current bg-transparent;
    }
    .dot {
      @apply w-1.5 h-1.5 rounded-full bg-current;
    }
    .sm {
      @apply px-2 py-0 text-[10px] gap-1;
    }
    .lg {
      @apply px-3 py-1 text-sm gap-2;
    }
  `;

  @property({ type: String }) variant:
    | 'default'
    | 'primary'
    | 'success'
    | 'warning'
    | 'danger'
    | 'info' = 'default';
  @property({ type: String }) size: 'sm' | 'md' | 'lg' = 'md';
  @property({ type: String }) tone: 'solid' | 'outline' = 'solid';
  @property({ type: Boolean }) dot = false;
  @property({ type: Boolean }) removable = false;
  @property({ type: String }) label = '';

  private handleRemove(e: Event) {
    e.stopPropagation();
    this.dispatchEvent(new CustomEvent('sg-remove', { composed: true }));
  }

  override render() {
    const classes = {
      badge: true,
      [this.variant]: true,
      [this.size]: true,
      outline: this.tone === 'outline',
    };

    return html`
      <span class=${classMap(classes)} role="status">
        ${this.dot ? html`<span class="dot" aria-hidden="true"></span>` : ''}
        <span>${this.label || this.textContent?.trim()}</span>
        ${
          this.removable
            ? html`<button
              type="button"
              class="ml-1 p-0.5 rounded hover:bg-black/10 dark:hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current"
              aria-label="Remove"
              @click=${this.handleRemove}
            >
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
                <path d="M3 3L9 9M9 3L3 9" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
              </svg>
            </button>`
            : ''
        }
      </span>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'sg-badge': Badge;
  }
}
