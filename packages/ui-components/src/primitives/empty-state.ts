import { css, html, LitElement } from 'lit';
import { customElement, property } from 'lit/decorators.js';

@customElement('sg-empty-state')
export class EmptyState extends LitElement {
  static override styles = css`
    :host {
      display: block;
    }
    .empty-state {
      @apply flex flex-col items-center justify-center text-center py-12 px-4;
    }
    .icon {
      @apply text-gray-300 dark:text-gray-600 mb-4;
    }
    .title {
      @apply text-lg font-medium text-gray-900 dark:text-white mb-1;
    }
    .description {
      @apply text-sm text-gray-500 dark:text-gray-400 max-w-sm mb-4;
    }
    .action {
      @apply mt-4;
    }
  `;

  @property({ type: String }) override title = 'No data';
  @property({ type: String }) description = '';
  @property({ type: String }) icon = 'file';
  @property({ type: String }) actionLabel = '';
  @property({ type: String }) actionVariant: 'primary' | 'secondary' | 'ghost' | 'danger' =
    'primary';

  private handleAction() {
    this.dispatchEvent(new CustomEvent('sg-action', { composed: true }));
  }

  override render() {
    const icons: Record<string, string> = {
      file: '<rect x="3" y="3" width="18" height="18" rx="2" ry="2" stroke="currentColor" stroke-width="1.5" fill="none"/><path d="M14 2v6h6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>',
      folder:
        '<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z" stroke="currentColor" stroke-width="1.5" fill="none"/>',
      search:
        '<circle cx="11" cy="11" r="8" stroke="currentColor" stroke-width="1.5" fill="none"/><path d="M21 21l-4.35-4.35" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>',
      inbox:
        '<path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2z" stroke="currentColor" stroke-width="1.5" fill="none"/><path d="M22 12l-10-7L2 12" stroke="currentColor" stroke-width="1.5" fill="none"/>',
      users:
        '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" stroke="currentColor" stroke-width="1.5" fill="none"/><circle cx="9" cy="7" r="4" stroke="currentColor" stroke-width="1.5" fill="none"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" stroke="currentColor" stroke-width="1.5" fill="none"/>',
      code: '<polyline points="16 18 22 12 16 6" stroke="currentColor" stroke-width="1.5" fill="none"/><polyline points="8 6 2 12 8 18" stroke="currentColor" stroke-width="1.5" fill="none"/>',
      database:
        '<ellipse cx="12" cy="5" rx="9" ry="3" stroke="currentColor" stroke-width="1.5" fill="none"/><path d="M3 5v14a9 3 0 0 0 18 0V5" stroke="currentColor" stroke-width="1.5" fill="none"/>',
      cloud:
        '<path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z" stroke="currentColor" stroke-width="1.5" fill="none"/>',
      network:
        '<circle cx="12" cy="12" r="3" fill="currentColor"/><path d="M12 1v3M12 20v3M4.22 4.22l2.12 2.12M17.66 17.66l2.12 2.12M1 12h3M20 12h3M4.22 19.78l2.12-2.12M17.66 6.34l2.12-2.12" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>',
    };

    const getIcon = (name: string): string => (icons[name] ?? icons['file']) as string;
    const svgContent = getIcon(this.icon);

    return html`
      <div class="empty-state">
        <div class="icon" aria-hidden="true">
          <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
            ${svgContent}
          </svg>
        </div>
        <h2 class="title">${this.title}</h2>
        ${this.description ? html`<p class="description">${this.description}</p>` : ''}
        ${
          this.actionLabel
            ? html`
              <div class="action">
                <sg-button variant=${this.actionVariant} @sg-click=${this.handleAction}>
                  ${this.actionLabel}
                </sg-button>
              </div>
            `
            : ''
        }
        <slot></slot>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'sg-empty-state': EmptyState;
  }
}
