import { css, html, LitElement } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { classMap } from 'lit/directives/class-map.js';

interface Aspect {
  id: string;
  name: string;
  icon?: string;
  active?: boolean;
  badge?: string | number;
}

@customElement('sg-aspect-panel')
export class AspectPanel extends LitElement {
  static override styles = css`
    :host {
      display: block;
    }
    .aspect-panel {
      @apply flex flex-col h-full;
    }
    .header {
      @apply px-4 py-3 border-b border-gray-200 dark:border-gray-700;
    }
    .title {
      @apply text-lg font-semibold text-gray-900 dark:text-white;
    }
    .aspects {
      @apply flex-1 overflow-auto divide-y divide-gray-200 dark:divide-gray-700;
    }
    .aspect {
      @apply flex items-center gap-3 px-4 py-3 cursor-pointer transition-colors
             hover:bg-gray-50 dark:hover:bg-gray-800;
    }
    .aspect.active {
      @apply bg-blue-50 dark:bg-blue-900/20;
    }
    .aspect-icon {
      @apply w-10 h-10 flex items-center justify-center rounded-lg bg-gray-100 dark:bg-gray-800;
    }
    .aspect-icon.active {
      @apply bg-blue-100 dark:bg-blue-900/30;
    }
    .aspect-content {
      @apply flex-1 min-w-0;
    }
    .aspect-name {
      @apply font-medium text-gray-900 dark:text-white truncate;
    }
    .aspect-badge {
      @apply flex-shrink-0 px-2 py-0.5 text-xs font-medium rounded-full bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300;
    }
  `;

  @property({ type: Array }) aspects: Aspect[] = [];
  @property({ type: String }) activeId = '';
  @property({ type: String }) override title = 'Aspects';
  @property({ type: String }) orientation: 'vertical' | 'horizontal' = 'vertical';

  private handleClick(aspect: Aspect) {
    this.activeId = aspect.id;
    this.dispatchEvent(new CustomEvent('sg-change', { detail: aspect, composed: true }));
  }

  override render() {
    return html`
      <div class="aspect-panel">
        <div class="header">
          <h2 class="title">${this.title}</h2>
        </div>
        <div class="aspects" role="tablist" aria-orientation=${this.orientation}>
          ${this.aspects.map(
            (aspect) => html`
              <button
                class="aspect ${classMap({ active: this.activeId === aspect.id })}"
                role="tab"
                aria-selected=${this.activeId === aspect.id}
                @click=${() => this.handleClick(aspect)}
              >
                <div class="aspect-icon ${classMap({ active: this.activeId === aspect.id })}">
                  ${
                    aspect.icon
                      ? html`<sg-icon name=${aspect.icon} size="md" style="color: ${this.activeId === aspect.id ? 'var(--color-primary)' : 'var(--color-text-secondary)'}"></sg-icon>`
                      : ''
                  }
                </div>
                <div class="aspect-content">
                  <div class="aspect-name">${aspect.name}</div>
                </div>
                ${
                  aspect.badge !== undefined
                    ? html`<span class="aspect-badge">${aspect.badge}</span>`
                    : ''
                }
              </button>
            `
          )}
        </div>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'sg-aspect-panel': AspectPanel;
  }
}
