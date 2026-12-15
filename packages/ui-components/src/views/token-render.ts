import { css, html, LitElement } from 'lit';
import { customElement, property } from 'lit/decorators.js';

interface Token {
  text: string;
  type?: string;
  probability?: number;
  logprob?: number;
}

@customElement('sg-token-render')
export class TokenRender extends LitElement {
  static override styles = css`
    :host {
      display: block;
    }
    .token-render {
      @apply font-mono text-sm leading-relaxed;
    }
    .token {
      @apply px-1 py-0.5 rounded transition-colors cursor-default;
    }
    .token:hover {
      @apply bg-gray-100 dark:bg-gray-800;
    }
    .token.high-prob {
      @apply bg-green-100 dark:bg-green-900/30;
    }
    .token.med-prob {
      @apply bg-yellow-100 dark:bg-yellow-900/30;
    }
    .token.low-prob {
      @apply bg-red-100 dark:bg-red-900/30;
    }
    .token.tooltip {
      @apply relative;
    }
    .token.tooltip:hover::after {
      content: attr(data-prob);
      @apply absolute bottom-full left-1/2 -translate-x-1/2 mb-1 px-2 py-1 text-xs bg-gray-900 dark:bg-gray-100 text-white dark:text-gray-900 rounded whitespace-nowrap;
    }
  `;

  @property() tokens: Token[] = [];
  @property({ type: Boolean }) showProbability = false;
  @property({ type: Boolean }) interactive = false;

  private getProbabilityClass(prob?: number): string {
    if (prob === undefined) return '';
    if (prob > 0.7) return 'high-prob';
    if (prob > 0.3) return 'med-prob';
    return 'low-prob';
  }

  private formatProbability(prob?: number): string {
    if (prob === undefined) return '';
    return `${(prob * 100).toFixed(1)}%`;
  }

  override render() {
    return html`
      <div class="token-render">
        ${this.tokens.map(
          (token) => html`
            <span
              class="token ${this.getProbabilityClass(token.probability)} ${this.showProbability && this.interactive ? 'tooltip' : ''}"
              data-prob=${this.formatProbability(token.probability)}
              @click=${() => this.dispatchEvent(new CustomEvent('sg-token-click', { detail: token, composed: true }))}
            >
              ${token.text}
            </span>
          `
        )}
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'sg-token-render': TokenRender;
  }
}
