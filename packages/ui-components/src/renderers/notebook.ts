import { css, html, LitElement } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';

interface NotebookCell {
  id: string;
  type: 'code' | 'markdown';
  content: string;
  output?: unknown;
  executionCount?: number;
  status?: 'idle' | 'running' | 'success' | 'error';
}

@customElement('sg-notebook')
export class Notebook extends LitElement {
  static override styles = css`
    :host {
      display: block;
      height: 100%;
    }
    .notebook {
      @apply h-full w-full flex flex-col overflow-auto;
    }
    .cell {
      @apply border-b border-gray-200 dark:border-gray-700 p-4;
    }
    .cell:last-child {
      @apply border-b-0;
    }
    .cell-header {
      @apply flex items-center gap-2 mb-2 text-xs text-gray-500 dark:text-gray-400;
    }
    .cell-type {
      @apply px-2 py-0.5 rounded text-xs font-medium;
    }
    .cell-type.code {
      @apply bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300;
    }
    .cell-type.markdown {
      @apply bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300;
    }
    .cell-status {
      @apply w-2 h-2 rounded-full;
    }
    .cell-status.idle {
      @apply bg-gray-400;
    }
    .cell-status.running {
      @apply bg-yellow-400 animate-pulse;
    }
    .cell-status.success {
      @apply bg-green-400;
    }
    .cell-status.error {
      @apply bg-red-400;
    }
    .cell-content {
      @apply font-mono text-sm;
    }
    .cell-output {
      @apply mt-2 p-3 rounded bg-gray-100 dark:bg-gray-800 font-mono text-sm whitespace-pre-wrap overflow-auto max-h-64;
    }
    .cell-output.error {
      @apply bg-red-50 dark:bg-red-900/20 text-red-800 dark:text-red-300;
    }
    .actions {
      @apply flex items-center gap-1 ml-auto;
    }
  `;

  @property({ type: Array }) cells: NotebookCell[] = [];
  @property({ type: Boolean }) editable = true;
  @state() private _editingId: string | null = null;

  private handleRunCell(cell: NotebookCell) {
    this.dispatchEvent(new CustomEvent('sg-run-cell', { detail: cell, composed: true }));
  }

  private handleEditCell(cell: NotebookCell) {
    this._editingId = cell.id;
    this.requestUpdate();
  }

  private handleSaveCell(cell: NotebookCell, content: string) {
    this.dispatchEvent(
      new CustomEvent('sg-save-cell', { detail: { ...cell, content }, composed: true })
    );
    this._editingId = null;
  }

  private handleCancelEdit() {
    this._editingId = null;
  }

  override render() {
    return html`
      <div class="notebook">
        ${this.cells.map(
          (cell) => html`
            <div class="cell">
              <div class="cell-header">
                <span class="cell-type ${cell.type}">${cell.type}</span>
                ${
                  cell.executionCount !== undefined
                    ? html`<span>[${cell.executionCount}]</span>`
                    : ''
                }
                <span class="cell-status ${cell.status || 'idle'}" title=${cell.status || 'idle'}></span>
                <div class="actions">
                  ${
                    this.editable && this._editingId !== cell.id
                      ? html`
                        <sg-button variant="ghost" size="sm" @sg-click=${() => this.handleEditCell(cell)}>
                          <sg-icon name="code" size="xs"></sg-icon>
                        </sg-button>
                        <sg-button variant="primary" size="sm" @sg-click=${() => this.handleRunCell(cell)}>
                          <sg-icon name="play" size="xs"></sg-icon>
                        </sg-button>
                      `
                      : this._editingId === cell.id
                        ? html`
                        <sg-button variant="primary" size="sm" @sg-click=${() => this.handleSaveCell(cell, (this.shadowRoot?.querySelector(`#cell-${cell.id}`) as HTMLTextAreaElement)?.value || cell.content)}>
                          <sg-icon name="check" size="xs"></sg-icon>
                        </sg-button>
                        <sg-button variant="ghost" size="sm" @sg-click=${this.handleCancelEdit}>
                          <sg-icon name="close" size="xs"></sg-icon>
                        </sg-button>
                      `
                        : ''
                  }
                </div>
              </div>
              ${
                this.editable && this._editingId === cell.id
                  ? html`
                    <textarea
                      id="cell-${cell.id}"
                      class="cell-content w-full min-h-[100px] p-2 rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900"
                      .value=${cell.content}
                      spellcheck="false"
                    ></textarea>
                  `
                  : cell.type === 'code'
                    ? html`
                    <pre class="cell-content"><code>${cell.content}</code></pre>
                  `
                    : html`
                    <div class="cell-content prose prose-sm dark:prose-invert max-w-none" .innerHTML=${cell.content}></div>
                  `
              }
              ${
                cell.output
                  ? html`
                    <div class="cell-output ${cell.status === 'error' ? 'error' : ''}">
                      ${typeof cell.output === 'string' ? cell.output : JSON.stringify(cell.output, null, 2)}
                    </div>
                  `
                  : ''
              }
            </div>
          `
        )}
        ${
          this.editable
            ? html`
              <div class="cell p-4">
                <sg-button variant="secondary" size="sm" @sg-click=${() => this.dispatchEvent(new CustomEvent('sg-add-cell', { composed: true }))}>
                  <sg-icon name="plus" size="sm"></sg-icon>
                  Add Cell
                </sg-button>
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
    'sg-notebook': Notebook;
  }
}
