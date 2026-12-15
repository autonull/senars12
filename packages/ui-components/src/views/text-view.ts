import DOMPurify from 'isomorphic-dompurify';
import { css, html, LitElement } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { marked } from 'marked';

@customElement('sg-text-view')
export class TextView extends LitElement {
  static override styles = css`
    :host {
      display: block;
    }
    .text-view {
      @apply prose prose-sm dark:prose-invert max-w-none;
    }
    .text-view code:not(pre code) {
      @apply bg-gray-100 dark:bg-gray-800 px-1.5 py-0.5 rounded text-sm font-mono;
    }
    .text-view pre {
      @apply bg-gray-900 dark:bg-gray-950 rounded-lg p-4 overflow-x-auto;
    }
    .text-view pre code {
      @apply bg-transparent p-0 text-sm;
    }
    .text-view h1,
    .text-view h2,
    .text-view h3,
    .text-view h4 {
      @apply text-gray-900 dark:text-white;
    }
    .text-view a {
      @apply text-blue-600 dark:text-blue-400 hover:underline;
    }
    .text-view blockquote {
      @apply border-l-4 border-gray-300 dark:border-gray-600 pl-4 italic text-gray-600 dark:text-gray-400;
    }
    .text-view table {
      @apply w-full border-collapse;
    }
    .text-view th,
    .text-view td {
      @apply border border-gray-300 dark:border-gray-600 px-3 py-2 text-left;
    }
    .text-view th {
      @apply bg-gray-100 dark:bg-gray-800 font-medium;
    }
  `;

  @property({ type: String }) content = '';
  @property({ type: Boolean }) markdown = true;
  @property({ type: Boolean }) sanitize = true;
  @state() private _rendered = '';

  override willUpdate(changed: Map<string, unknown>) {
    if (changed.has('content') || changed.has('markdown') || changed.has('sanitize')) {
      this.renderContent();
    }
  }

  private async renderContent() {
    if (this.markdown) {
      const html = await marked.parse(this.content);
      this._rendered = this.sanitize ? DOMPurify.sanitize(html) : html;
    } else {
      this._rendered = this.sanitize ? DOMPurify.sanitize(this.content) : this.content;
    }
  }

  override render() {
    return html`
      <div class="text-view" .innerHTML=${this._rendered}></div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'sg-text-view': TextView;
  }
}
