import { css, html, LitElement } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';

@customElement('sg-tooltip')
export class Tooltip extends LitElement {
  static override styles = css`
    :host {
      display: inline-block;
      position: relative;
    }
    .tooltip {
      @apply absolute z-50 px-2 py-1.5 text-xs font-medium text-white bg-gray-900 dark:bg-gray-100 dark:text-gray-900
             rounded shadow-lg whitespace-nowrap pointer-events-none opacity-0 invisible transition-all duration-150;
    }
    .tooltip::before {
      content: '';
      @apply absolute w-0 h-0 border-4 border-transparent;
    }
    .top {
      @apply bottom-full left-1/2 -translate-x-1/2 mb-2;
    }
    .top::before {
      @apply bottom-[-8px] left-1/2 -translate-x-1/2 border-t-gray-900 dark:border-t-gray-100;
    }
    .bottom {
      @apply top-full left-1/2 -translate-x-1/2 mt-2;
    }
    .bottom::before {
      @apply top-[-8px] left-1/2 -translate-x-1/2 border-b-gray-900 dark:border-b-gray-100;
    }
    .left {
      @apply right-full top-1/2 -translate-y-1/2 mr-2;
    }
    .left::before {
      @apply right-[-8px] top-1/2 -translate-y-1/2 border-l-gray-900 dark:border-l-gray-100;
    }
    .right {
      @apply left-full top-1/2 -translate-y-1/2 ml-2;
    }
    .right::before {
      @apply left-[-8px] top-1/2 -translate-y-1/2 border-r-gray-900 dark:border-r-gray-100;
    }
    :host([open]) .tooltip {
      @apply opacity-100 visible;
    }
    :host([open]) .trigger {
      @apply relative z-10;
    }
  `;

  @property({ type: String }) content = '';
  @property({ type: String }) position: 'top' | 'bottom' | 'left' | 'right' = 'top';
  @property({ type: Number }) delay = 200;
  @property({ type: Boolean, reflect: true }) open = false;
  @state() private _timeout: ReturnType<typeof setTimeout> | null = null;

  private show() {
    if (this._timeout) return;
    this._timeout = setTimeout(() => {
      this.open = true;
      this._timeout = null;
    }, this.delay);
  }

  private hide() {
    if (this._timeout) {
      clearTimeout(this._timeout);
      this._timeout = null;
    }
    this.open = false;
  }

  override connectedCallback() {
    super.connectedCallback();
    this.addEventListener('mouseenter', this.show);
    this.addEventListener('focusin', this.show);
    this.addEventListener('mouseleave', this.hide);
    this.addEventListener('focusout', this.hide);
  }

  override disconnectedCallback() {
    super.disconnectedCallback();
    this.removeEventListener('mouseenter', this.show);
    this.removeEventListener('focusin', this.show);
    this.removeEventListener('mouseleave', this.hide);
    this.removeEventListener('focusout', this.hide);
    if (this._timeout) {
      clearTimeout(this._timeout);
    }
  }

  override render() {
    return html`
      <slot class="trigger" @slotchange=${() => {
        this.hide();
      }}></slot>
      <div class="tooltip ${this.position}" role="tooltip">${this.content}</div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'sg-tooltip': Tooltip;
  }
}
