/**
 * CompositionView — renders a Composition into a CSS grid of dumb surfaces.
 *
 * The only grid-rendering code in the product: the shell, the Studio and the Lab
 * all mount arrangements through here. Cells are mounted imperatively so surface
 * elements keep their state across re-renders; a cell that is itself a
 * composition recurses (a nested `<composition-view>`), which is how variety is
 * unbounded without new components.
 */

import { css, html, nothing, type TemplateResult } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { BaseComponent } from '../core/base-component';
import { cellTag } from '../core/surface';
import type { Cell, Composition } from '../framework/composition';
import { areaName, cellAreaNames, layoutOf } from '../framework/layout';
import { surfaceFor, surfaceTag } from '../framework/surface';

export { cellTag } from '../core/surface';

@customElement('composition-view')
export class CompositionView extends BaseComponent {
  static override styles = css`
    :host {
      display: block;
      width: 100%;
      height: 100%;
      overflow: hidden;
    }
    .grid {
      display: grid;
      width: 100%;
      height: 100%;
      min-height: 0;
    }
    .cell {
      min-width: 0;
      min-height: 0;
      overflow: hidden;
      position: relative;
      display: flex;
      flex-direction: column;
      outline: 1px solid var(--colors-semantic-border-subtle);
      outline-offset: -1px;
    }
    .cell > * {
      flex: 1 1 auto;
      min-height: 0;
    }
    /* Narrow viewports: fixed multi-column templates (an IDE rail, a preset
       grid) crush panes to nothing. Stack every cell full-width instead and
       let the grid scroll; each pane keeps a usable minimum height. */
    @media (max-width: 820px) {
      :host { overflow-y: auto; }
      .grid {
        height: auto;
        min-height: 100%;
        grid-template-columns: minmax(0, 1fr) !important;
        grid-template-rows: none !important;
        grid-template-areas: none !important;
        grid-auto-rows: minmax(240px, auto);
      }
      .cell { grid-area: auto !important; }
    }
  `;

  @property({ type: Object }) composition?: Composition;

  /** The composition object whose cells are currently mounted. */
  private mountedFor?: Composition;

  protected override updated(): void {
    const composition = this.composition;
    if (!composition || this.mountedFor === composition) return;
    this.mountedFor = composition;
    this.dataset.composition = composition.id;
    this.mountCells(composition);
  }

  private mountCells(composition: Composition): void {
    const grid = this.renderRoot.querySelector<HTMLElement>('.grid');
    if (!grid) return;
    const areas = cellAreaNames(composition.cells);
    composition.cells.forEach((cell, index) => {
      const slot = grid.querySelector<HTMLElement>(`[data-area="${areas[index]}"]`);
      if (slot) slot.replaceChildren(this.createElementFor(cell));
    });
  }

  private createElementFor(cell: Cell): HTMLElement {
    if ('surface' in cell) {
      const element = document.createElement(cellTag(cell.surface));
      if (cell.viewId) (element as HTMLElement & { viewId?: string }).viewId = cell.viewId;
      if (cell.view) (element as HTMLElement & { viewSeed?: unknown }).viewSeed = cell.view;
      return element;
    }
    const nested = document.createElement('composition-view') as CompositionView;
    nested.composition = cell.composition;
    return nested;
  }

  protected override render(): TemplateResult {
    const composition = this.composition;
    if (!composition) return html`${nothing}`;
    const { columns, rows, areas } = layoutOf(composition);
    const cellAreas = cellAreaNames(composition.cells);
    return html`
      <div
        class="grid"
        style="grid-template-columns:${columns};grid-template-rows:${rows};grid-template-areas:${areas}"
      >
        ${composition.cells.map(
          (_cell, index) =>
            html`<section
              class="cell"
              data-area=${cellAreas[index]}
              style="grid-area:${cellAreas[index]}"
            ></section>`
        )}
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'composition-view': CompositionView;
  }
}
