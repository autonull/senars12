/**
 * The Graph renderer's own surface (§3.1/§3.3): the table/2D/3D variants are
 * Graph-local chrome, not shell chrome. Keeping them here lets `WorkspaceHost`
 * mount one renderer element per mode without the shell knowing which tag a
 * graph is — the same discipline that keeps panels out of the shell.
 *
 * Both viewport branches render lazy elements (imported here so every host
 * registers them): `lazy-graph-viewport` pulls the real 2D SpaceGraph
 * adapter on connect, `lazy-spacegraph-viewport` pulls the 3D stack on
 * connect (3D) — neither heavy stack loads until its mode renders. `s-view`
 * is registered by the view barrel, matching how this module references tags.
 *
 * When `view-id` is set, this surface owns an independent viewport scope so
 * multiple graph views can each have their own zoom/pan/lens/filter state.
 */
import { css, html, nothing, type TemplateResult } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { BaseComponent } from '../../core/base-component';
import { $graphNodes, $graphShape, $viewportMode, $workspaceGraph } from '../../core/store';
import { getGlobalViewScope, getViewScope, type ViewScope, type ViewSeed } from '../../core/view-scope';
import { GRAPH_VIEW_SPEC } from '../views/graph-view-spec';
import '../../spacegraph/lazy-spacegraph-viewport';
import '../../spacegraph/graph-visualization';
import '../lazy-graph-viewport';
import '../../apps/shared/graph-toolbar';
@customElement('graph-surface')
export class GraphSurface extends BaseComponent {
  static override styles = css`
    :host {
      display: flex;
      flex-direction: column;
      flex: 1;
      min-height: 0;
      position: relative;
    }
    graph-toolbar {
      flex: 0 0 auto;
      z-index: 1;
    }
    graph-viewport, lazy-graph-viewport, spacegraph-viewport, lazy-spacegraph-viewport, s-view, graph-visualization { flex: 1; min-height: 0; min-width: 0; }
    .empty {
      position: absolute;
      inset: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 6px;
      padding: 24px;
      text-align: center;
      pointer-events: none;
      color: var(--colors-semantic-text-muted);
      font-family: var(--typography-fontFamilies-ui);
      font-size: var(--typography-scale-sm);
      line-height: var(--typography-lineHeights-relaxed);
    }
    .empty strong {
      color: var(--colors-semantic-text-secondary);
      font-weight: var(--typography-fontWeights-medium);
      font-size: var(--typography-scale-base);
    }
    .empty code {
      font-family: var(--typography-fontFamilies-data);
      background: var(--colors-semantic-accent-primary-subtle);
      padding: 1px 5px;
      border-radius: 4px;
      color: var(--colors-semantic-text-primary);
    }
  `;
  @property({ type: String, attribute: 'view-id' }) viewId?: string;
  /** Initial scope seed authored by the composition cell (hosts set before connect). */
  @property({ attribute: false }) viewSeed?: ViewSeed;

  private scope?: ViewScope;

  override connectedCallback(): void {
    super.connectedCallback();
    if (this.viewId) {
      this.scope = getViewScope(this.viewId, this.viewSeed);
      this.watch(this.scope.shape);
      this.watch(this.scope.mode);
      this.watch(this.scope.visualization);
    } else {
      this.watch($graphShape);
      this.watch($viewportMode);
      this.watch(getGlobalViewScope().visualization);
    }
    this.watch($graphNodes);
    this.watch($workspaceGraph);
  }
  protected override render(): TemplateResult {
    const shape = this.scope ? this.scope.shape.get() : $graphShape.get();
    const mode = this.scope ? this.scope.mode.get() : $viewportMode.get();
    const visualization = this.scope
      ? this.scope.visualization.get()
      : getGlobalViewScope().visualization.get();
    const flat = visualization === 'treemap' || visualization === 'bubble';
    const empty = !flat && $graphNodes.get().size === 0 && $workspaceGraph.get().blocks.size === 0;
    const viewport =
      shape === 'table'
        ? html`<s-view budget="full" .chrome=${false} .spec=${GRAPH_VIEW_SPEC}></s-view>`
        : flat
          ? html`<graph-visualization .viewId=${this.viewId}></graph-visualization>`
          : mode === '3d'
            ? html`<lazy-spacegraph-viewport .viewId=${this.viewId}></lazy-spacegraph-viewport>`
            : html`<lazy-graph-viewport .viewId=${this.viewId}></lazy-graph-viewport>`;
    return html`
      <graph-toolbar .viewId=${this.viewId}></graph-toolbar>
      ${viewport}
      ${
        empty
          ? html`<div class="empty">
              <strong>No concepts yet</strong>
              <span>Add a belief in the composer — e.g. <code>&lt;bird --&gt; animal&gt;.</code> — and the graph draws it.</span>
            </div>`
          : nothing
      }
    `;
  }
}
declare global {
  interface HTMLElementTagNameMap {
    'graph-surface': GraphSurface;
  }
}
