import { css, html, LitElement } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { classMap } from 'lit/directives/class-map.js';

@customElement('sg-banner')
export class Banner extends LitElement {
  static override styles = css`
    :host {
      display: block;
    }
    .banner {
      @apply relative rounded-lg border p-4 flex items-start gap-3;
    }
    .info {
      @apply bg-blue-50 border-blue-200 text-blue-900 dark:bg-blue-900/20 dark:border-blue-800 dark:text-blue-300;
    }
    .success {
      @apply bg-green-50 border-green-200 text-green-900 dark:bg-green-900/20 dark:border-green-800 dark:text-green-300;
    }
    .warning {
      @apply bg-yellow-50 border-yellow-200 text-yellow-900 dark:bg-yellow-900/20 dark:border-yellow-800 dark:text-yellow-300;
    }
    .danger {
      @apply bg-red-50 border-red-200 text-red-900 dark:bg-red-900/20 dark:border-red-800 dark:text-red-300;
    }
    .icon {
      @apply flex-shrink-0 mt-0.5;
    }
    .content {
      @apply flex-1 min-w-0;
    }
    .title {
      @apply font-medium text-base;
    }
    .message {
      @apply text-sm mt-1;
    }
    .actions {
      @apply flex items-center gap-2 mt-3;
    }
    .dismiss {
      @apply flex-shrink-0 p-1 rounded hover:bg-black/10 dark:hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current;
    }
  `;

  @property({ type: String }) variant: 'info' | 'success' | 'warning' | 'danger' = 'info';
  @property({ type: String }) override title = '';
  @property({ type: Boolean }) dismissible = false;
  @property({ type: Boolean, reflect: true }) open = true;
  @state() private _dismissed = false;

  private dismiss() {
    this._dismissed = true;
    this.open = false;
    this.dispatchEvent(new CustomEvent('sg-dismiss', { composed: true }));
  }

  override render() {
    if (this._dismissed || !this.open) return html``;

    const icons: Record<string, string> = {
      info: '<circle cx="12" cy="12" r="10" stroke="currentColor" stroke-width="2" fill="none"/><path d="M12 16v-4M12 8h.01" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
      success:
        '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M22 4L12 14.01l-3-3" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
      warning:
        '<path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" stroke="currentColor" stroke-width="2" fill="none"/><path d="M12 9v4M12 17h.01" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
      danger:
        '<circle cx="12" cy="12" r="10" stroke="currentColor" stroke-width="2" fill="none"/><path d="M15 9l-6 6M9 9l6 6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    };

    const bannerClasses = {
      banner: true,
      [this.variant]: true,
    };

    return html`
      <div class=${classMap(bannerClasses)} role="alert">
        <div class="icon" aria-hidden="true">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            ${icons[this.variant]}
          </svg>
        </div>
        <div class="content">
          ${this.title ? html`<div class="title">${this.title}</div>` : ''}
          <div class="message"><slot></slot></div>
          <div class="actions"><slot name="actions"></slot></div>
        </div>
        ${
          this.dismissible
            ? html`
              <button
                type="button"
                class="dismiss"
                aria-label="Dismiss"
                @click=${this.dismiss}
              >
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
                </svg>
              </button>
            `
            : ''
        }
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'sg-banner': Banner;
  }
}
