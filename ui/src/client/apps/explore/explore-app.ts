import { html, nothing, type TemplateResult } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { graphStats, graphSurfaceStyles, graphViewport } from '../shared/graph-surface';
import { type AppDescriptor, defineApp } from '../../framework/app';
import { defineBundle } from '../../framework/bundle';
import type { Composition } from '../../framework/composition';
import type { SurfaceDescriptor } from '../../framework/surface';
import {
  $activeLens,
  $graphLayer,
  $graphShape,
  $viewportMode,
  $workspaceGraph,
  BaseComponent,
  projectWorkspaceGraph,
} from '../../kernel/index';

/** The Explore app surface — mounted in the viewport. */
@customElement('explore-surface')
export class ExploreSurface extends BaseComponent {
  static override styles = graphSurfaceStyles;

  @state() private projection = { nodes: new Map(), edges: new Map() };

  override connectedCallback(): void {
    super.connectedCallback();
    this.watch($activeLens);
    this.watch($graphLayer);
    this.watchWith($workspaceGraph, () => this.updateProjection());
  }

  private updateProjection(): void {
    const graph = $workspaceGraph.get();
    this.projection = projectWorkspaceGraph(graph);
    this.requestUpdate();
  }

  protected override render(): TemplateResult {
    const hasGraph = this.projection.nodes.size > 0 || this.projection.edges.size > 0;
    const graphShape = $graphShape.get();
    const viewportMode = $viewportMode.get();
    const lens = $activeLens.get();
    const layer = $graphLayer.get();

    return html`
      <div class="app">
        <div class="viewport">
          <div class="graph-container">
            ${
              hasGraph
                ? html`
                  ${graphViewport({ mode: lens, layer, shape: graphShape }, viewportMode)}
                  ${graphStats(this.projection.nodes.size, this.projection.edges.size)}
                `
                : html`
                  <div class="empty">
                    <h2>No graph data yet</h2>
                    <p>
                      The concept graph appears here as beliefs and goals are added.
                      Use <a href="../ask/">Ask</a> to add your first belief.
                    </p>
                  </div>
                `
            }
          </div>
        </div>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'explore-surface': ExploreSurface;
  }
}

/** Explore app surfaces — viewport + optional panels. */
const exploreSurfaces: SurfaceDescriptor[] = [
  {
    id: 'explore-surface',
    label: 'Explore',
    title: 'Graph Explorer',
    icon: 'graph',
    placement: 'viewport',
    tag: 'explore-surface',
  },
];

/** Explore's default composition — one graph-bearing cell; the shell supplies the chrome. */
const exploreComposition: Composition = {
  id: 'explore',
  name: 'Explore',
  layout: 'auto',
  cells: [{ surface: 'explore-surface' }],
  globals: {
    lens: 'belief',
    layer: 'both',
    shape: 'graph',
    mode: '2d',
    fit: 'legible',
    filter: 'all',
  },
};

/** Explore app descriptor — one bundle of contributions plus the shell contract. */
export const EXPLORE_APP: AppDescriptor<'explore'> = defineApp({
  bundle: defineBundle({
    id: 'explore',
    name: 'Explore',
    description: 'Graph exploration — lenses, layers, and filters over the concept graph.',
    surfaces: {
      viewport: exploreSurfaces,
    },
  }),
  icon: 'graph',
  composition: exploreComposition,
  defaultLens: 'belief',
  defaultGraphLayer: 'both',
  defaultCapabilityFilter: 'all',
  connection: {
    url: '/ws',
    reconnect: true,
  },
  capability: 'language',
});

/** The Explore app id for registration and routing. */
export const EXPLORE_APP_ID = EXPLORE_APP.id;
