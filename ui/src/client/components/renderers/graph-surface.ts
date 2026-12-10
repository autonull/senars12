/**
 * The Graph renderer's own surface (§3.1/§3.3): the table/2D/3D variants are
 * Graph-local chrome, not shell chrome. Keeping them here lets `WorkspaceHost`
 * mount one renderer element per mode without the shell knowing which tag a
 * graph is — the same discipline that keeps panels out of the shell.
 *
 * Both viewport branches render lazy elements (imported here so every host
 * registers them): `lazy-graph-viewport` pulls the real `graph-viewport` on
 * connect (2D), `lazy-spacegraph-viewport` pulls the 3D/WebGPU stack on
 * connect (3D) — neither heavy stack loads until its mode renders. `s-view`
 * is registered by the view barrel, matching how this module references tags.
 */

import { css, html } from 'lit';
import { customElement } from 'lit/decorators.js';
import { BaseComponent } from '../../core/base-component';
import { $graphShape, $viewportMode } from '../../core/store';
import { GRAPH_VIEW_SPEC } from '../views/graph-view-spec';
import '../../spacegraph/lazy-spacegraph-viewport';
import '../lazy-graph-viewport';

@customElement('graph-surface')
export class GraphSurface extends BaseComponent {
  static override styles = css`
    :host { display: flex; flex: 1; min-height: 0; }
    graph-viewport, lazy-graph-viewport, spacegraph-viewport, lazy-spacegraph-viewport, s-view { flex: 1; min-height: 0; }
  `;

  override connectedCallback(): void {
    super.connectedCallback();
    this.watch($graphShape);
    this.watch($viewportMode);
  }

  override render() {
    if ($graphShape.get() === 'table') {
      return html`<s-view budget="full" .chrome=${false} .spec=${GRAPH_VIEW_SPEC}></s-view>`;
    }
    if ($viewportMode.get() === '3d') return html`<lazy-spacegraph-viewport></lazy-spacegraph-viewport>`;
    return html`<lazy-graph-viewport></lazy-graph-viewport>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'graph-surface': GraphSurface;
  }
}
