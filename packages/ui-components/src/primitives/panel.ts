import { css, html, LitElement } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { classMap } from 'lit/directives/class-map.js';

@customElement('sg-panel')
export class Panel extends LitElement {
  static override styles = css`
    :host {
      display: block;
    }
    .panel {
      @apply bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm;
    }
    .panel.elevated {
      @apply shadow-md;
    }
    .panel.outlined {
      @apply border-2;
    }
    .panel.filled {
      @apply bg-gray-50 dark:bg-gray-800 border-none;
    }
    .header {
      @apply px-4 py-3 border-b border-gray-200 dark:border-gray-700 flex items-center justify-between;
    }
    .header:empty {
      @apply hidden;
    }
    .title {
      @apply text-lg font-semibold text-gray-900 dark:text-white;
    }
    .content {
      @apply p-4;
    }
    .footer {
      @apply px-4 py-3 border-t border-gray-200 dark:border-gray-700 flex items-center justify-end gap-2;
    }
  `;

  @property({ type: String }) variant: 'default' | 'elevated' | 'outlined' | 'filled' = 'default';
  @property({ type: String }) override title = '';

  override render() {
    const classes = {
      panel: true,
      [this.variant]: true,
    };

    return html`
      <div class=${classMap(classes)}>
        ${
          this.title
            ? html`<div class="header"><span class="title">${this.title}</span><slot name="header-actions"></slot></div>`
            : html`<div class="header"><slot name="header-actions"></slot></div>`
        }
        <div class="content"><slot></slot></div>
        <div class="footer"><slot name="footer"></slot></div>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'sg-panel': Panel;
  }
}
