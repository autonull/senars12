import { css, html, LitElement } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { classMap } from 'lit/directives/class-map.js';

interface ComposerFocusItem {
  id: string;
  title: string;
  description?: string;
  type: 'task' | 'file' | 'concept' | 'note';
  metadata?: Record<string, unknown>;
}

@customElement('sg-composer-focus')
export class ComposerFocus extends LitElement {
  static override styles = css`
    :host {
      display: block;
    }
    .composer-focus {
      @apply flex flex-col h-full;
    }
    .header {
      @apply flex items-center justify-between px-4 py-3 border-b border-gray-200 dark:border-gray-700;
    }
    .title {
      @apply text-lg font-semibold text-gray-900 dark:text-white;
    }
    .count {
      @apply text-sm text-gray-500 dark:text-gray-400;
    }
    .list {
      @apply flex-1 overflow-auto divide-y divide-gray-200 dark:divide-gray-700;
    }
    .item {
      @apply px-4 py-3 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors;
    }
    .item.selected {
      @apply bg-blue-50 dark:bg-blue-900/20;
    }
    .item-header {
      @apply flex items-start gap-3;
    }
    .item-icon {
      @apply flex-shrink-0 mt-0.5;
    }
    .item-content {
      @apply flex-1 min-w-0;
    }
    .item-title {
      @apply font-medium text-gray-900 dark:text-white truncate;
    }
    .item-description {
      @apply text-sm text-gray-500 dark:text-gray-400 mt-1 truncate;
    }
    .item-type {
      @apply text-xs px-2 py-0.5 rounded-full;
    }
    .type-task {
      @apply bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-300;
    }
    .type-file {
      @apply bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300;
    }
    .type-concept {
      @apply bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300;
    }
    .type-note {
      @apply bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-300;
    }
    .empty {
      @apply flex flex-col items-center justify-center h-full text-gray-500 dark:text-gray-400 p-8;
    }
  `;

  @property({ type: Array }) items: ComposerFocusItem[] = [];
  @property({ type: String }) selectedId = '';
  @property({ type: String }) override title = 'Focus';
  @state() private _filter = '';

  private handleSelect(item: ComposerFocusItem) {
    this.selectedId = item.id;
    this.dispatchEvent(new CustomEvent('sg-select', { detail: item, composed: true }));
  }

  private get filteredItems() {
    if (!this._filter) return this.items;
    return this.items.filter(
      (i) =>
        i.title.toLowerCase().includes(this._filter.toLowerCase()) ||
        i.description?.toLowerCase().includes(this._filter.toLowerCase())
    );
  }

  private getTypeIcon(type: string): string {
    switch (type) {
      case 'task':
        return 'check';
      case 'file':
        return 'code';
      case 'concept':
        return 'network';
      case 'note':
        return 'type';
      default:
        return 'file';
    }
  }

  override render() {
    const typeClasses = {
      'type-task': 'type-task',
      'type-file': 'type-file',
      'type-concept': 'type-concept',
      'type-note': 'type-note',
    };

    return html`
      <div class="composer-focus">
        <div class="header">
          <h2 class="title">${this.title}</h2>
          <span class="count">${this.filteredItems.length} items</span>
        </div>
        ${
          this.items.length > 0
            ? html`
              <div class="list">
                ${this.filteredItems.map(
                  (item) => html`
                    <div
                      class="item ${classMap({ selected: this.selectedId === item.id })}"
                      @click=${() => this.handleSelect(item)}
                    >
                      <div class="item-header">
                        <div class="item-icon">
                          <sg-icon name=${this.getTypeIcon(item.type)} size="sm" style="color: var(--icon-color)"></sg-icon>
                        </div>
                        <div class="item-content">
                          <div class="item-title">${item.title}</div>
                          ${item.description ? html`<div class="item-description">${item.description}</div>` : ''}
                          <span class="item-type ${typeClasses[item.type as keyof typeof typeClasses] || ''}">${item.type}</span>
                        </div>
                      </div>
                    </div>
                  `
                )}
              </div>
            `
            : html`
              <div class="empty">
                <sg-icon name="search" size="xl"></sg-icon>
                <p class="mt-2">No focus items</p>
              </div>
            `
        }
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'sg-composer-focus': ComposerFocus;
  }
}
