/**
 * HUD — the original cognitive HUD, demoted to an app (P7).
 *
 * The full-featured workspace with graph, panels, chat, lenses, and renderers.
 * Kept for power users but not the default entry point.
 */
import { html, nothing, type TemplateResult } from 'lit';
import { graphStats, graphSurfaceStyles, graphViewport } from '../shared/graph-surface';
import { customElement, state } from 'lit/decorators.js';
import { eventBus } from '../../core/events';
import { PANEL_DEFS, panelSurfaces } from '../../core/panel-defs';
import { rendererSurfaces } from '../../core/renderer-defs';
import {
  $selectedNodeIds,
  $viewSelection,
  setWorkspaceFocus,
  setWorkspaceSelection,
} from '../../core/store';
import { type AppDescriptor, defineApp } from '../../framework/app';
import { defineBundle } from '../../framework/bundle';
import type { Composition } from '../../framework/composition';
import type { SurfaceDescriptor } from '../../framework/surface';
import { projectWorkspaceGraph } from '../../kernel/domain';
import {
  $activeLens,
  $graphLayer,
  $graphShape,
  $viewportMode,
  $workspaceGraph,
  BaseComponent,
  narsBackend,
  send,
} from '../../kernel/index';

/** The HUD app surface — mounted in the viewport. */
@customElement('hud-surface')
export class HudSurface extends BaseComponent {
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
    'hud-surface': HudSurface;
  }
}

/** HUD app surfaces — viewport with panels. */
const hudSurfaces: SurfaceDescriptor[] = [
  {
    id: 'hud-surface',
    label: 'HUD',
    title: 'Cognitive HUD',
    icon: 'dashboard',
    placement: 'viewport',
    tag: 'hud-surface',
  },
  // Panels
  ...panelSurfaces(),
];

/** HUD's default composition — one graph-bearing cell plus its panels. */
const hudComposition: Composition = {
  id: 'hud',
  name: 'HUD',
  layout: 'auto',
  cells: [{ surface: 'hud-surface' }],
  globals: {
    lens: 'belief',
    layer: 'both',
    shape: 'graph',
    mode: '2d',
    fit: 'legible',
    filter: 'all',
  },
};

/** HUD app descriptor — one bundle of contributions plus the shell contract. */
export const HUD_APP: AppDescriptor<'hud'> = defineApp({
  bundle: defineBundle({
    id: 'hud',
    name: 'HUD',
    description: 'Full cognitive workspace — graph, panels, chat, lenses, renderers.',
    surfaces: {
      viewport: hudSurfaces.filter((s) => s.placement === 'viewport'),
      panel: hudSurfaces.filter((s) => s.placement === 'panel'),
    },
  }),
  icon: 'dashboard',
  composition: hudComposition,
  defaultLens: 'belief',
  defaultGraphLayer: 'both',
  defaultCapabilityFilter: 'all',
  connection: {
    url: '/ws',
    reconnect: true,
  },
  capability: 'language',
});

/** The HUD app id for registration and routing. */
export const HUD_APP_ID = HUD_APP.id;
