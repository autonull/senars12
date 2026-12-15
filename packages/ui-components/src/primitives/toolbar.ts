import { css, html, LitElement } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';

@customElement('sg-toolbar')
export class Toolbar extends LitElement {
  static override styles = css`
    :host {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem;
    }
    .toolbar {
      @apply flex flex-wrap items-center gap-2;
      width: 100%;
    }
    .group {
      @apply flex items-center gap-1.5;
    }
    .group:not(:last-child)::after {
      content: '';
      @apply w-px h-6 bg-gray-200 dark:bg-gray-700 mx-1.5;
    }
    .item {
      @apply flex items-center gap-1.5;
    }
    .spacer {
      @apply flex-1;
    }
    .overflow {
      @apply relative;
    }
    .overflow-menu {
      @apply absolute right-0 top-full z-50 mt-1 min-w-[160px] rounded-lg border border-gray-200 dark:border-gray-700
             bg-white dark:bg-gray-800 shadow-lg py-1 opacity-0 invisible transform translate-y-1
             transition-all duration-150;
    }
    .overflow.open .overflow-menu {
      @apply opacity-100 visible translate-y-0;
    }
    .overflow-item {
      @apply flex w-full items-center gap-2 px-3 py-1.5 text-sm text-gray-700 dark:text-gray-300
             hover:bg-gray-100 dark:hover:bg-gray-700;
    }
  `;

  @property({ type: Boolean }) overflow = false;
  @state() private _overflowOpen = false;

  private toggleOverflow() {
    this._overflowOpen = !this._overflowOpen;
  }

  private handleClickOutside(e: Event) {
    if (this._overflowOpen && !(e.target as Node).isConnected) {
      this._overflowOpen = false;
    }
  }

  override connectedCallback() {
    super.connectedCallback();
    document.addEventListener('click', this.handleClickOutside);
  }

  override disconnectedCallback() {
    super.disconnectedCallback();
    document.removeEventListener('click', this.handleClickOutside);
  }

  override render() {
    const children = Array.from(this.querySelectorAll('[slot]')) as HTMLElement[];
    const overflowItems = children.filter((c) => c.slot === 'overflow');

    return html`
      <div class="toolbar" role="toolbar">
        <div class="group">
          <slot name="start"></slot>
        </div>
        <div class="group">
          <slot></slot>
        </div>
        <div class="group spacer"><slot name="center"></slot></div>
        <div class="group">
          <slot name="end"></slot>
        </div>
        ${
          this.overflow && overflowItems.length > 0
            ? html`
              <div class="group overflow ${this._overflowOpen ? 'open' : ''}" @click=${this.toggleOverflow}>
                <button
                  type="button"
                  class="item p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                  aria-expanded=${this._overflowOpen}
                  aria-haspopup="true"
                  aria-label="More actions"
                >
                  <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                    <circle cx="10" cy="10" r="1.5" fill="currentColor"/>
                    <circle cx="10" cy="5" r="1.5" fill="currentColor"/>
                    <circle cx="10" cy="15" r="1.5" fill="currentColor"/>
                  </svg>
                </button>
                <div class="overflow-menu" role="menu">
                  ${overflowItems.map((item) => html`<div class="overflow-item" role="menuitem">${item}</div>`)}
                </div>
              </div>
            `
            : ''
        }
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'sg-toolbar': Toolbar;
  }
}
