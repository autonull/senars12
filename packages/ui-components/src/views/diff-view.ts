import { css, html, LitElement } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';

interface DiffLine {
  type: 'added' | 'removed' | 'unchanged';
  content: string;
  oldLineNumber?: number;
  newLineNumber?: number;
}

@customElement('sg-diff-view')
export class DiffView extends LitElement {
  static override styles = css`
    :host {
      display: block;
      height: 100%;
    }
    .diff-view {
      @apply h-full w-full flex flex-col;
    }
    .header {
      @apply flex items-center justify-between px-4 py-2 border-b border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900;
    }
    .stats {
      @apply flex items-center gap-4 text-sm;
    }
    .stat.added {
      @apply text-green-600 dark:text-green-400;
    }
    .stat.removed {
      @apply text-red-600 dark:text-red-400;
    }
    .editor-container {
      @apply flex-1 overflow-auto;
    }
    table {
      @apply w-full border-collapse text-sm font-mono;
    }
    td {
      @apply px-3 py-1;
    }
    .line-number {
      @apply w-12 text-right text-gray-400 dark:text-gray-500 select-none;
    }
    .line-number.blank {
      @apply text-gray-200 dark:text-gray-700;
    }
    .line-content {
      @apply whitespace-pre-wrap;
    }
    .added {
      @apply bg-green-50 dark:bg-green-900/20;
    }
    .removed {
      @apply bg-red-50 dark:bg-red-900/20;
    }
    .added .line-content {
      @apply text-green-800 dark:text-green-300;
    }
    .removed .line-content {
      @apply text-red-800 dark:text-red-300 line-through;
    }
    .unchanged .line-content {
      @apply text-gray-700 dark:text-gray-300;
    }
    .gutter {
      @apply w-8 text-center text-gray-300 dark:text-gray-600 select-none;
    }
  `;

  @property({ type: Array }) diff: DiffLine[] = [];
  @property({ type: Boolean }) splitView = false;
  @state() private _stats = { added: 0, removed: 0 };

  override willUpdate(changed: Map<string, unknown>) {
    if (changed.has('diff')) {
      this._stats = this.diff.reduce(
        (acc, line) => {
          if (line.type === 'added') acc.added++;
          else if (line.type === 'removed') acc.removed++;
          return acc;
        },
        { added: 0, removed: 0 }
      );
    }
  }

  override render() {
    return html`
      <div class="diff-view">
        <div class="header">
          <div class="stats">
            <span class="stat added">+${this._stats.added}</span>
            <span class="stat removed">-${this._stats.removed}</span>
          </div>
          <div class="actions">
            <sg-button variant="ghost" size="sm" @sg-click=${() => (this.splitView = !this.splitView)}>
              ${this.splitView ? 'Unified' : 'Split'}
            </sg-button>
            <slot name="actions"></slot>
          </div>
        </div>
        <div class="editor-container">
          <table>
            <tbody>
              ${this.diff.map(
                (line) => html`
                  <tr class=${line.type}>
                    <td class="line-number">${line.oldLineNumber ?? ''}</td>
                    <td class="line-number">${line.newLineNumber ?? ''}</td>
                    <td class="line-content">${line.content || ' '}</td>
                  </tr>
                `
              )}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'sg-diff-view': DiffView;
  }
}
