import { css, html, LitElement } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { classMap } from 'lit/directives/class-map.js';

interface Column<T> {
  key: string;
  header: string;
  width?: string;
  render?: (row: T, value: unknown) => unknown;
  sortable?: boolean;
  align?: 'left' | 'center' | 'right';
}

@customElement('sg-table-view')
export class TableView<
  T extends Record<string, unknown> = Record<string, unknown>,
> extends LitElement {
  static override styles = css`
    :host {
      display: block;
      height: 100%;
    }
    .table-view {
      @apply h-full w-full flex flex-col;
    }
    .header {
      @apply flex items-center justify-between px-4 py-2 border-b border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900;
    }
    .table-container {
      @apply flex-1 overflow-auto;
    }
    table {
      @apply w-full border-collapse text-sm;
    }
    th,
    td {
      @apply px-4 py-3 text-left;
    }
    th {
      @apply font-medium text-gray-500 dark:text-gray-400 bg-gray-50 dark:bg-gray-800
             sticky top-0 z-10 border-b border-gray-200 dark:border-gray-700;
    }
    th.sortable {
      @apply cursor-pointer select-none hover:bg-gray-100 dark:hover:bg-gray-700;
    }
    td {
      @apply border-b border-gray-100 dark:border-gray-800;
    }
    tr:hover td {
      @apply bg-gray-50 dark:bg-gray-800/50;
    }
    tr.selected td {
      @apply bg-blue-50 dark:bg-blue-900/20;
    }
    .sort-icon {
      @apply inline-flex ml-1 w-4 h-4;
    }
    .empty {
      @apply text-center py-8 text-gray-500 dark:text-gray-400;
    }
    .cell-center {
      @apply text-center;
    }
    .cell-right {
      @apply text-right;
    }
  `;

  @property({ type: Array }) columns: Column<T>[] = [];
  @property({ type: Array }) rows: T[] = [];
  @property({ type: String }) selectedKey = '';
  @property({ type: String }) keyField = 'id';
  @property({ type: Boolean }) striped = false;
  @property({ type: Boolean }) hoverable = true;
  @state() private _sortColumn = '';
  @state() private _sortDirection: 'asc' | 'desc' = 'asc';

  private handleSort(column: Column<T>) {
    if (!column.sortable) return;
    if (this._sortColumn === column.key) {
      this._sortDirection = this._sortDirection === 'asc' ? 'desc' : 'asc';
    } else {
      this._sortColumn = column.key;
      this._sortDirection = 'asc';
    }
    this.rows = [...this.rows].sort((a, b) => {
      const aVal = a[column.key] as string | number;
      const bVal = b[column.key] as string | number;
      const dir = this._sortDirection === 'asc' ? 1 : -1;
      if (aVal < bVal) return -1 * dir;
      if (aVal > bVal) return 1 * dir;
      return 0;
    });
    this.requestUpdate();
  }

  private handleRowClick(row: T) {
    this.selectedKey = String(row[this.keyField]);
    this.dispatchEvent(new CustomEvent('sg-select', { detail: row, composed: true }));
  }

  private getSortIcon(column: Column<T>) {
    if (this._sortColumn !== column.key) return '';
    return this._sortDirection === 'asc'
      ? html`<svg class="sort-icon" viewBox="0 0 16 16" fill="currentColor"><path d="M4 10l4-6 4 6H4z"/></svg>`
      : html`<svg class="sort-icon" viewBox="0 0 16 16" fill="currentColor"><path d="M4 6l4 6 4-6H4z"/></svg>`;
  }

  override render() {
    return html`
      <div class="table-view">
        <div class="header">
          <slot name="header"></slot>
          <div class="actions">
            <slot name="actions"></slot>
          </div>
        </div>
        <div class="table-container">
          ${
            this.rows.length === 0
              ? html`<div class="empty"><slot name="empty">No data</slot></div>`
              : html`
                <table>
                  <thead>
                    <tr>
                      ${this.columns.map(
                        (col) => html`
                          <th
                            class=${classMap({ sortable: col.sortable ?? false })}
                            style=${col.width ? `width: ${col.width}` : ''}
                            @click=${() => this.handleSort(col)}
                          >
                            ${col.header} ${col.sortable ? this.getSortIcon(col) : ''}
                          </th>
                        `
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    ${this.rows.map(
                      (row) => html`
                        <tr
                          class=${classMap({ selected: String(row[this.keyField]) === this.selectedKey })}
                          @click=${() => this.handleRowClick(row)}
                        >
                          ${this.columns.map(
                            (col) => html`
                              <td class=${classMap({ 'cell-center': col.align === 'center', 'cell-right': col.align === 'right' } as Record<string, boolean>)}>
                                ${col.render ? col.render(row, row[col.key]) : String(row[col.key] ?? '')}
                              </td>
                            `
                          )}
                        </tr>
                      `
                    )}
                  </tbody>
                </table>
              `
          }
        </div>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'sg-table-view': TableView;
  }
}
