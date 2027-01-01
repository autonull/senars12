import { css, html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { BaseComponent } from '../../core/base-component';
import { registerViewAdapter } from '../../core/view-adapter';
import { formatCell } from '../../core/view-projection';
import type { Budget, TableDataset, ViewSelection } from '../../core/view-spec';
import { type ViewOptions, viewOptionsFor } from '../../core/view-options';

/** Renders a full `TableDataset`; a row click selects its id. */
@customElement('s-table')
export class TableView extends BaseComponent {
  static override styles = css`
    :host {
      display: block;
      overflow: auto;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-family: var(--typography-fontFamilies-data);
      font-size: var(--typography-scale-xs);
    }
    th,
    td {
      text-align: left;
      padding: var(--spacing-scale-1) var(--spacing-scale-2);
      border-bottom: 1px solid var(--colors-semantic-border-subtle);
    }
    th {
      color: var(--colors-semantic-text-muted);
      font-weight: var(--typography-fontWeights-semibold);
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }
    th button {
      display: inline-flex; align-items: center; gap: 4px;
      background: transparent; border: none; padding: 0; margin: 0;
      color: inherit; font: inherit; cursor: pointer;
    }
    th button:hover,
    th button:focus-visible { color: var(--colors-semantic-text-primary); outline: none; }
    td {
      color: var(--colors-semantic-text-secondary);
      font-variant-numeric: tabular-nums;
    }
    table.compact th,
    table.compact td { padding: 1px var(--spacing-scale-1); }
    table.nowrap th,
    table.nowrap td { white-space: nowrap; }
    tbody tr {
      cursor: pointer;
    }
    tbody tr:hover {
      background: var(--colors-semantic-bg-panel-hover);
    }
    tbody tr.selected {
      background: var(--colors-semantic-accent-primary-subtle);
    }
    .empty {
      padding: var(--spacing-scale-3);
      color: var(--colors-semantic-text-muted);
      font-size: var(--typography-scale-xs);
    }
  `;
  @property({ attribute: false }) data: TableDataset | null = null;
  @property({ attribute: false }) budget: Budget = 'full';
  @property({ attribute: false }) selection: ViewSelection | null = null;
  @property({ attribute: false }) options: ViewOptions = viewOptionsFor('table');
  @state() private sortColumn: string | null = null;
  @state() private sortDirection: 'asc' | 'desc' = 'asc';

  private sortBy(column: string): void {
    if (this.sortColumn === column) {
      this.sortDirection = this.sortDirection === 'asc' ? 'desc' : 'asc';
    } else {
      this.sortColumn = column;
      this.sortDirection = 'asc';
    }
  }

  private onSortKey(event: KeyboardEvent, column: string): void {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    this.sortBy(column);
  }

  private sorted(rows: Record<string, unknown>[]): Record<string, unknown>[] {
    if (!this.sortColumn || !this.options.sortable) return rows;
    const column = this.sortColumn;
    const direction = this.sortDirection === 'asc' ? 1 : -1;
    return [...rows].sort((a, b) => {
      const left = a[column];
      const right = b[column];
      if (typeof left === 'number' && typeof right === 'number') return (left - right) * direction;
      return String(left ?? '').localeCompare(String(right ?? '')) * direction;
    });
  }

  override render() {
    const dataset = this.data;
    if (!dataset || dataset.rows.length === 0)
      return html`<div class="empty">No rows yet — records appear here once the source has items.</div>`;
    const selected = this.selection?.focus;
    const classes = [
      `density-${this.options.density}`,
      this.options.density === 'compact' ? 'compact' : '',
      this.options.wrap ? '' : 'nowrap',
    ]
      .filter(Boolean)
      .join(' ');
    return html`
      <table class=${classes}>
        <thead>
          <tr>
            ${dataset.columns.map(
              (column) => html`<th scope="col"
                aria-sort=${
                  this.options.sortable
                    ? this.sortColumn === column.id
                      ? this.sortDirection === 'asc'
                        ? 'ascending'
                        : 'descending'
                      : 'none'
                    : nothing
                }>
                ${
                  this.options.sortable
                    ? html`<button type="button" data-action="sort-column" data-column=${column.id}
                        aria-label=${`Sort by ${column.label}`}
                        @click=${() => this.sortBy(column.id)}
                        @keydown=${(event: KeyboardEvent) => this.onSortKey(event, column.id)}>
                        ${column.label}
                        ${this.sortColumn === column.id ? (this.sortDirection === 'asc' ? '↑' : '↓') : ''}
                      </button>`
                    : column.label
                }
              </th>`
            )}
          </tr>
        </thead>
        <tbody>
          ${this.sorted(dataset.rows).map((row, index) => {
            const id = String(row.id ?? index);
            return html`<tr class=${id === selected ? 'selected' : ''} @click=${() => this.select(id)}>
              ${dataset.columns.map((column) => html`<td>${formatCell(row[column.id])}</td>`)}
            </tr>`;
          })}
        </tbody>
      </table>
    `;
  }

  private select(id: string): void {
    this.dispatchEvent(
      new CustomEvent('view-select', { detail: { id }, bubbles: true, composed: true })
    );
  }
}

registerViewAdapter({
  shape: 'table',
  tag: 's-table',
  budgets: ['full'],
  interactions: ['select', 'multi-select', 'filter', 'highlight'],
  optionKeys: ['sortable', 'wrap', 'density'],
});
