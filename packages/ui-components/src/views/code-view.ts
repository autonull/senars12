import { css, html, LitElement } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';

@customElement('sg-code-view')
export class CodeView extends LitElement {
  static override styles = css`
    :host {
      display: block;
      height: 100%;
    }
    .code-view {
      @apply h-full w-full flex flex-col;
    }
    .header {
      @apply flex items-center justify-between px-4 py-2 border-b border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900;
    }
    .language {
      @apply text-sm font-medium text-gray-500 dark:text-gray-400;
    }
    .actions {
      @apply flex items-center gap-2;
    }
    .editor-container {
      @apply flex-1 relative overflow-hidden;
    }
    pre {
      @apply m-0 p-4 overflow-auto text-sm font-mono text-gray-900 dark:text-gray-100 bg-white dark:bg-gray-950;
    }
    code {
      @apply whitespace-pre;
    }
    .line-numbers {
      @apply absolute left-0 top-0 bottom-0 w-12 px-2 text-right text-gray-400 dark:text-gray-500
             border-r border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900
             select-none pointer-events-none;
    }
    .line-number {
      @apply block h-5 leading-5;
    }
    .line-number.current {
      @apply text-blue-500 font-medium;
    }
  `;

  @property({ type: String }) code = '';
  @property({ type: String }) language = 'typescript';
  @property({ type: Boolean }) readOnly = true;
  @property({ type: Boolean }) showLineNumbers = true;
  @property({ type: Number }) highlightLine = 0;
  @property({ type: String }) theme = 'github-dark';
  @state() private _lines: string[] = [];

  override willUpdate(changed: Map<string, unknown>) {
    if (changed.has('code')) {
      this._lines = this.code.split('\n');
    }
  }

  private copyCode() {
    navigator.clipboard.writeText(this.code);
    this.dispatchEvent(new CustomEvent('sg-copy', { composed: true }));
  }

  override render() {
    return html`
      <div class="code-view">
        <div class="header">
          <span class="language">${this.language}</span>
          <div class="actions">
            <sg-button variant="ghost" size="sm" @sg-click=${this.copyCode} aria-label="Copy code">
              <sg-icon name="code" size="sm"></sg-icon>
              <span>Copy</span>
            </sg-button>
            <slot name="actions"></slot>
          </div>
        </div>
        <div class="editor-container">
          ${
            this.showLineNumbers
              ? html`
                <div class="line-numbers" aria-hidden="true">
                  ${this._lines.map(
                    (_, i) =>
                      html`<span class="line-number ${i + 1 === this.highlightLine ? 'current' : ''}">${i + 1}</span>`
                  )}
                </div>
              `
              : ''
          }
          <pre><code class="language-${this.language}">${this.code}</code></pre>
        </div>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'sg-code-view': CodeView;
  }
}
