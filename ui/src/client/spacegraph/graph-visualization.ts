/**
 * Flat graph visualizations (treemap/bubble) — one Lit host over the shared
 * GraphViewAdapter contract (TODO36 §5.3). Selection/focus/claim lookup stays
 * on the same atoms as the network graph, and the legend states the encoding
 * metrics explicitly (unknown confidence is never rendered as false/zero).
 */
import { css, html, type TemplateResult } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { BaseComponent } from '../core/base-component';
import { createActivationController, type ActivationController } from '../core/activation';
import {
  $collapsedBlocks,
  $focus,
  $graphEdges,
  $graphNodes,
  $selectedNodeId,
  $selectedNodeIds,
  $workspaceGraph,
  eventBus,
  send,
  setWorkspaceFocus,
  setWorkspaceSelection,
} from '../core/index';
import { $cognitiveEvents, $knowledgeClaims } from '../core/store';
import { $focusStack } from '../kernel/state';
import { focus } from '../framework/coordinates';
import { getGlobalViewScope, getViewScope, type ViewScope } from '../core/view-scope';
import {
  getGraphVisualization,
  type GraphViewAdapter,
  type GraphViewEvent,
  type GraphViewSpec,
} from '../core/graph-view-spec';
import { buildGraphViewSpec } from './graph-view-model';
import { graphEncodingLegend } from './graph-legend';
import './visualizations/treemap';
import './visualizations/bubble';

@customElement('graph-visualization')
export class GraphVisualization extends BaseComponent {
  static override styles = css`
    :host { display: block; position: relative; width: 100%; height: 100%; min-height: 0; background: var(--colors-semantic-bg-base); }
    .canvas { position: absolute; inset: 0; overflow: hidden; }
    .canvas svg { display: block; width: 100%; height: 100%; }
    .legend {
      position: absolute; right: 12px; bottom: 12px; z-index: 2;
      display: flex; flex-direction: column; gap: var(--spacing-scale-1);
      padding: var(--spacing-scale-2) var(--spacing-scale-3);
      background: var(--colors-semantic-bg-panel-solid);
      border: 1px solid var(--colors-semantic-border-default);
      border-radius: var(--borderRadius-component-panel);
      font-family: var(--typography-fontFamilies-data);
      font-size: var(--typography-scale-xs);
      color: var(--colors-semantic-text-secondary);
      max-width: 280px;
    }
    .legend-title { color: var(--colors-semantic-text-primary); font-weight: var(--typography-fontWeights-semibold); }
    .legend summary { cursor: pointer; list-style: none; }
    .legend summary::-webkit-details-marker { display: none; }
    .legend-body { display: flex; flex-direction: column; gap: var(--spacing-scale-1); }
    @media (max-width: 480px) {
      .legend {
        right: 8px; bottom: 8px; max-width: calc(100vw - 16px);
        font-size: 10px; padding: var(--spacing-scale-1) var(--spacing-scale-2);
      }
      .legend summary::after { content: ' ▾'; color: var(--colors-semantic-text-muted); }
      .legend:not([open]) summary::after { content: ' ▸'; }
    }
    .scale { height: 8px; border-radius: 999px; border: 1px solid var(--colors-semantic-border-subtle); background: linear-gradient(90deg, color-mix(in srgb, var(--colors-cognitiveLens-belief-primary) 25%, transparent), var(--colors-cognitiveLens-belief-primary)); }
    .legend-row { display: flex; align-items: center; gap: var(--spacing-scale-2); }
    .hollow { width: 10px; height: 10px; border-radius: 50%; border: 1px solid var(--colors-epistemic-unknown-primary); }
    .empty { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; color: var(--colors-semantic-text-muted); font-size: var(--typography-scale-sm); text-align: center; padding: 24px; }
  `;

  @property({ type: String, attribute: 'view-id' }) viewId?: string;
  @state() private specVersion = 0;
  @state() private empty = false;

  private adapter: GraphViewAdapter | null = null;
  private adapterVisualization = '';
  private activation: ActivationController = createActivationController();
  private spec: GraphViewSpec | null = null;
  private unsubscribeAdapter?: () => void;
  private mountedHost: HTMLElement | null = null;
  private loader = false;

  private get scope(): ViewScope {
    return this.viewId ? getViewScope(this.viewId) : getGlobalViewScope();
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.activation.register({
      suspend: () => this.adapter?.suspend(),
      resume: () => this.adapter?.resume(),
    });
    const scope = this.scope;
    const sources: Array<{ subscribe(fn: () => void): () => void; get(): unknown }> = [
      $graphNodes,
      $graphEdges,
      $workspaceGraph,
      $collapsedBlocks,
      $knowledgeClaims,
      $cognitiveEvents,
      $focus,
      $selectedNodeId,
      $selectedNodeIds,
      scope.source,
      scope.modifiers,
      scope.visualization,
      scope.encoding,
      scope.lens,
      scope.layer,
      scope.filter,
      scope.selectedNodeIds,
      scope.selectedNodeId,
      scope.focus,
    ];
    for (const source of sources) this.watchWith(source as any, () => void this.sync());
    eventBus.on('theme:change', this.onTheme);
  }

  override disconnectedCallback(): void {
    eventBus.off('theme:change', this.onTheme);
    this.unsubscribeAdapter?.();
    this.unsubscribeAdapter = undefined;
    this.adapter?.dispose();
    this.adapter = null;
    this.activation.dispose();
    super.disconnectedCallback();
  }

  private onTheme = (): void => {
    this.adapter?.update(this.spec ?? buildGraphViewSpec('2d', 'graph', this.scope));
  };

  setSurfaceActivity(active: boolean, visible: boolean): void {
    this.activation.setActive(active);
    this.activation.setVisible(visible);
  }

  protected override async firstUpdated(): Promise<void> {
    this.mountedHost = this.renderRoot.querySelector<HTMLElement>('.canvas');
    await this.sync();
  }

  private async sync(): Promise<void> {
    const scope = this.scope;
    const spec = buildGraphViewSpec('2d', 'graph', scope);
    this.spec = spec;
    this.empty = spec.nodes.filter((node) => node.visible !== false).length === 0;
    this.specVersion++;
    const host = this.mountedHost ?? this.renderRoot.querySelector<HTMLElement>('.canvas');
    if (!host) return;
    const visualizationId = spec.visualization;
    if (!this.adapter || this.adapterVisualization !== visualizationId) {
      if (this.loader) return;
      this.loader = true;
      try {
        this.unsubscribeAdapter?.();
        this.adapter?.dispose();
        const descriptor = getGraphVisualization(visualizationId);
        const adapter = descriptor?.createAdapter('2d');
        if (!adapter) {
          this.adapter = null;
          return;
        }
        this.adapter = adapter;
        this.adapterVisualization = visualizationId;
        host.replaceChildren();
        this.unsubscribeAdapter = adapter.subscribe((event) => this.onGraphEvent(event));
        await adapter.mount(host);
        adapter.update(spec);
      } finally {
        this.loader = false;
      }
      return;
    }
    this.adapter.update(spec);
  }

  private onGraphEvent(event: GraphViewEvent): void {
    if (event.type === 'background-click') {
      const scope = this.scope;
      scope.selectedNodeId.set(null);
      scope.selectedNodeIds.set(new Set());
      scope.focus.set(null);
      $selectedNodeId.set(null);
      setWorkspaceSelection([]);
      return;
    }
    if (event.type === 'node-click') {
      const node = this.spec?.nodes.find((candidate) => candidate.id === event.id);
      if (!node) return;
      const scope = this.scope;
      scope.selectedNodeId.set(node.id);
      scope.selectedNodeIds.set(new Set([node.id]));
      scope.focus.set(focus.concept(node.term ?? node.id));
      $selectedNodeId.set(node.id);
      $focusStack.set(focus.concept(node.term ?? node.id));
      setWorkspaceSelection([node.id]);
      setWorkspaceFocus(node.id);
      const claimTerm = (node.data as Record<string, unknown> | undefined)?.claimTerm;
      if (typeof claimTerm === 'string') send({ type: 'knowledge.claim', term: claimTerm });
    }
  }

  protected override render(): TemplateResult {
    const spec = this.spec;
    const dimmed = this.empty;
    const legend = spec ? graphEncodingLegend(spec) : null;
    return html`
      <div class="canvas" data-visualization=${spec?.visualization ?? 'network'}></div>
      ${dimmed ? html`<div class="empty">No nodes for this source yet. Pick a source or add a belief.</div>` : ''}
      ${spec && legend
        ? html`<details class="legend" data-action="graph-encoding-legend" data-spec-version=${this.specVersion} open>
            <summary class="legend-title">${legend.title}</summary>
            <div class="legend-body">
              ${legend.showScale ? html`<span class="scale" aria-hidden="true"></span>` : ''}
              ${legend.rows.map((row) => html`<span class="legend-row">${row}</span>`)}
              ${legend.unknown
                ? html`<span class="legend-row"><span class="hollow" aria-hidden="true"></span><span>◌ Unknown / abstained (never false)</span></span>`
                : ''}
            </div>
          </details>`
        : ''}
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'graph-visualization': GraphVisualization;
  }
}
