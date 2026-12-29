import cytoscape, { type Core } from 'cytoscape';
import { css, html } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { edgeKey } from '../../shared/index';
import { GraphRenderer } from '../core/graph-renderer';
import {
  $activeLens,
  $capabilityFilter,
  $chatMessages,
  $collapsedBlocks,
  $conversationLayout,
  $focus,
  $focusTerm,
  $graphEdges,
  $graphFilter,
  $graphFit,
  $graphLayer,
  $graphMeta,
  $graphNodes,
  $layoutScope,
  $selectedEdgeId,
  $selectedNodeId,
  $selectedNodeIds,
  $viewport,
  $workspaceGraph,
  // UI.17 attention runtime
  attendFocus,
  BaseComponent,
  coalesce,
  evaluateLens,
  eventBus,
  layerVisible,
  linkRefFor,
  mountTestApi,
  narsBackend,
  projectWorkspaceGraph,
  resolveBlockRef,
  revealBlock,
  send,
  setActiveLayout,
  setConversationLayout,
  setGraphLayer,
  setWorkspaceFocus,
  setWorkspaceSelection,
  tierOf,
  tierToZoom,
  toggleCollapsed,
  WORKSPACE_RECT,
} from '../core/index';
import { applyWorkspaceOp, type WorkspaceGraph, type WorkspaceOp } from '../core/workspace-graph';
import { focusKey, focusRefId, MIND_FOCUS } from '../framework/coordinates';
import { applyDelta, clearNodeStyles } from '../utils/adapter-2d';
import { layoutConversationThread } from '../utils/graph-layout';
import {
  FIT_PADDING,
  type GraphFit,
  getLoDTier,
  LOD_TRANSITION,
  labelCutoff,
  settleZoom,
  showsHtmlBody,
  showsLabel,
} from '../utils/graph-scaling';
import { computeHtmlLabels, type HtmlLabelData } from '../utils/html-labels';
import { layoutRegistry } from '../utils/layout-registry';
import { theme } from '../utils/theme';
import { createThrottled } from '../utils/throttle';
import { createViewportSync, persistViewport } from '../utils/viewport-utils';
import './graph-minimap';
import './graph-popover';
import './graph-legend';
import './node-body';
import './ambient-layer';

/** Registry of active GraphViewport instances for renderer communication. */
const viewportRegistry = new Map<string, GraphViewport>();

export function getViewportInstance(key = 'default'): GraphViewport | undefined {
  return viewportRegistry.get(key);
}

export function registerViewportInstance(instance: GraphViewport, key = 'default'): () => void {
  viewportRegistry.set(key, instance);
  return () => viewportRegistry.delete(key);
}

/** The surface-agnostic shape of a cytoscape element, for block resolution. */
type CyElement = { id(): string };

/**
 * The workspace block a graph element stands for: a conversation node already
 * carries its block ref as its id, an engine node resolves through the attached
 * backend. One resolution for the inspector, the graph menu and the popovers, so
 * a node and its block never drift apart.
 */
const blockRefOf = (node: CyElement): string | undefined =>
  resolveBlockRef($workspaceGraph.get(), narsBackend, node.id());

/** One-line label clipped to a rect/node budget; the full term stays in data for popovers. */
const shortLabel = (label: string, maxChars: number): string =>
  label.length > maxChars ? `${label.slice(0, maxChars - 1)}…` : label;

const CHAT_NODE_STYLE = {
  shape: 'round-rectangle',
  'border-color': theme.colors.borderDefault,
  'border-width': 1.5,
};

@customElement('graph-viewport')
export class GraphViewport extends BaseComponent {
  static override styles = css`
    :host {
      display: block;
      position: relative;
      flex: 1;
      background: var(--colors-semantic-bg-base);
      min-height: 0;
    }
    #cy-container {
      width: 100%;
      height: 100%;
      position: relative;
      background-image: radial-gradient(
        ellipse 90% 70% at 50% 42%,
        rgba(255, 255, 255, 0.04),
        transparent 65%
      );
    }
    #cy-container:focus-visible {
      outline: 2px solid var(--colors-semantic-focus-ring);
      outline-offset: -2px;
    }
    .warning {
      position: absolute;
      bottom: 8px;
      left: 8px;
      background: rgba(255, 176, 0, 0.1);
      border-left: 2px solid var(--colors-primitive-warning);
      padding: 4px 8px;
      font-family: var(--typography-fontFamilies-data);
      font-size: 0.65rem;
      color: var(--colors-primitive-warning);
      pointer-events: none;
    }
    .warning.budget {
      bottom: 36px;
      color: var(--colors-semantic-text-secondary);
      border-left-color: var(--colors-semantic-border-subtle);
      background: var(--colors-semantic-bg-panel);
    }
    .html-label {
      position: absolute;
      pointer-events: none;
      overflow: hidden;
      background: transparent;
      z-index: 100;
    }
    .html-label .graph-message {
      transform-origin: top left;
    }
    .html-label.block-label {
      overflow: visible;
    }

    /* Context menu */
    .context-menu {
      position: absolute;
      background: var(--colors-semantic-bg-panel-solid);
      border: 1px solid var(--colors-semantic-border-default);
      border-radius: var(--borderRadius-component-panel);
      padding: var(--spacing-scale-1);
      font-family: var(--typography-fontFamilies-data);
      font-size: var(--typography-scale-xs);
      z-index: var(--zIndex-layers-popover);
      box-shadow: 0 4px 12px rgba(0,0,0,0.3);
      min-width: 140px;
    }
    .context-item {
      display: flex;
      align-items: center;
      gap: var(--spacing-scale-2);
      width: 100%;
      padding: var(--spacing-scale-2) var(--spacing-scale-3);
      border: none;
      background: transparent;
      color: var(--colors-semantic-text-primary);
      cursor: pointer;
      transition: var(--transitions-fast);
      text-align: left;
      border-radius: var(--borderRadius-component-input);
    }
    .context-item:hover {
      background: var(--colors-semantic-bg-panel-hover);
      color: var(--colors-semantic-accent-primary);
    }
    .context-divider {
      height: 1px;
      background: var(--colors-semantic-border-subtle);
      margin: var(--spacing-scale-1) 0;
    }
  `;
  private cy: Core | null = null;
  private mounted = { current: false };
  private viewportSync: ReturnType<typeof createViewportSync> | null = null;
  private popoverTimer: ReturnType<typeof setTimeout> | null = null;
  private contextTarget: string | null = null;
  private prevNodeCount = 0;
  private focusedRef?: string;
  #unregisterViewport?: () => void;
  /** Re-fit when the host resizes (grid/split panes), so content never lands offscreen. */
  #resizeObserver?: ResizeObserver;
  #resizeSettle?: ReturnType<typeof createThrottled>;
  #viewportPublish?: ReturnType<typeof createThrottled>;
  /** How many projections this viewport is nested inside, when embedded (§Move 2.1). */
  @property({ type: Number }) embedDepth = 0;
  /** A burst of store notifications is one sync per frame, not one per message (§Perf). */
  private readonly syncFrame = coalesce(() => this.applyGraphSync());
  @state() private htmlLabels = new Map<string, HtmlLabelData>();
  /** Bodies the node budget held back — surfaced so the cap is never silent (§Move 2.2). */
  @state() private hiddenBodies = 0;
  @state() private nodePopover: { x: number; y: number; ref?: string; link?: string } | null = null;
  @state() private contextMenu: { x: number; y: number; nodeId: string; blockRef?: string } | null =
    null;
  @state() private legendOpen = false;
  // LOD (Level of Detail) thresholds for performance
  private readonly LOD_EDGE_THIN_ZOOM = 0.3;

  override connectedCallback() {
    super.connectedCallback();
    this.#unregisterViewport = registerViewportInstance(this);

    // Initialize viewport sync utility
    this.viewportSync = createViewportSync(() => this.cy, this.mounted, false);

    const renderer = new GraphRenderer(this.watchWith.bind(this), {
      syncGraph: () => this.syncGraph(),
      applyLens: () => {
        if (!this.cy) return;
        clearNodeStyles(this.cy);
        const delta = evaluateLens();
        applyDelta(this.cy, delta);
        this.viewportSync?.restoreLensViewport();
      },
      applyGraphFilter: () => this.applyGraphFilter(),
      restoreViewport: (vp) => this.viewportSync?.restoreViewport(vp),
      centerOnNode: (id) => this.centerOnNode(id),
      applyWorkspaceOps: (ops) => this.applyWorkspaceOps(ops),
    });
    renderer.connect();
    this.watchWith($workspaceGraph, () => this.syncGraph());
    this.watchWith($graphLayer, () => this.applyGraphFilter());
    this.watchWith($graphFit, () => this.settleView());
    this.watchWith($collapsedBlocks, () => {
      if (!this.cy) return;
      this.syncWorkspaceLayer(this.cy);
      this.applyGraphFilter();
    });
    this.watchFocus();
    eventBus.on('graph:layout', this.layoutHandler);
    eventBus.on('graph:zoom-in', this.zoomIn);
    eventBus.on('graph:zoom-out', this.zoomOut);
    eventBus.on('graph:fit', this.fitGraph);
    eventBus.on('graph:search', this.searchGraph);
    eventBus.on('graph:pan-to', this.panTo);
    eventBus.on('graph:legend-toggle', this.toggleLegend);
    mountTestApi('graph', {
      getNodeCount: () => this.cy?.nodes().length ?? 0,
      getEdgeCount: () => this.cy?.edges().length ?? 0,
      getNodeData: (id: string) => this.cy?.getElementById(id).data() ?? null,
      getEdgeData: (source: string, target: string) => {
        const key = `${source}->${target}`;
        return $graphEdges.get().get(key) ?? null;
      },
      getAllNodeIds: () => this.cy?.nodes().map((n) => n.id()) ?? [],
      getAllEdgeIds: () =>
        this.cy?.edges().map((e) => `${e.data('source')}->${e.data('target')}`) ?? [],
      /** Structured endpoints: the joined id string is ambiguous for NARS terms (`-->` contains `->`). */
      getAllEdges: () =>
        this.cy?.edges().map((e) => ({
          id: e.id(),
          source: e.data('source') as string,
          target: e.data('target') as string,
        })) ?? [],
      clickNode: (id: string) => {
        const node = this.cy?.getElementById(id);
        if (node && node.length) node.emit('tap');
        else {
          $selectedNodeId.set(id);
          setWorkspaceSelection([id]);
        }
      },
      /** Select a workspace block without the tap path's focus/center animation. */
      selectBlock: (id: string) => setWorkspaceSelection([id]),
      clickEdge: (source: string, target: string) => {
        const edge = this.cy?.edges(`[source="${source}"][target="${target}"]`);
        if (edge?.length) edge.emit('tap');
      },
      setGraphData: (nodes: Map<string, any>, edges: Map<string, any>) => {
        $graphNodes.set(nodes);
        $graphEdges.set(edges);
      },
      /** Deterministic layout for visual captures: no animation, exact name. */
      setLayout: (name: string, opts: { fit?: boolean } = {}) => {
        if (!this.cy) return;
        const def = layoutRegistry.get(name);
        if (!def) return;
        // Keep the toolbar's layout select truthful: the forced layout becomes
        // the scope's active layout, exactly as a toolbar selection does.
        setActiveLayout(name);
        layoutRegistry.runLayout(this.cy, name, { fit: opts.fit ?? true, animate: false });
      },
      /** The live zoom + pan, for the legibility assertion (§T.4). */
      getViewport: () => (this.cy ? { zoom: this.cy.zoom(), pan: this.cy.pan() } : null),
      /** Mounted HTML bodies and the held-back remainder (§Move 2.2). */
      getHtmlBodyBudget: () => ({ mounted: this.htmlLabels.size, hidden: this.hiddenBodies }),
      /** Set a deterministic zoom, centred — for LoD captures (§Move 2.4). */
      setZoom: (level: number) => {
        if (!this.cy) return;
        this.cy.zoom({
          level,
          renderedPosition: { x: this.cy.width() / 2, y: this.cy.height() / 2 },
        });
        this.applyLOD(level);
      },
      /** The on-screen edge (px) of every reasoning node, for the legibility assertion (§T.4). */
      getRenderedNodeSizes: () =>
        this.cy
          ?.nodes()
          .filter((n) => !n.hasClass('workspace'))
          .map((n) => ({ id: n.id(), size: Math.min(n.renderedWidth(), n.renderedHeight()) })) ??
        [],
    });
  }

  override disconnectedCallback() {
    super.disconnectedCallback();
    this.syncFrame.cancel();
    this.#unregisterViewport?.();
    eventBus.off('graph:layout', this.layoutHandler);
    eventBus.off('graph:zoom-in', this.zoomIn);
    eventBus.off('graph:zoom-out', this.zoomOut);
    eventBus.off('graph:fit', this.fitGraph);
    eventBus.off('graph:search', this.searchGraph);
    eventBus.off('graph:pan-to', this.panTo);
    eventBus.off('graph:legend-toggle', this.toggleLegend);
    this.#resizeObserver?.disconnect();
    this.#resizeSettle?.cancel();
    this.#viewportPublish?.cancel();
    this.cy?.destroy();
  }

  private toggleLegend = () => {
    this.legendOpen = !this.legendOpen;
  };

  override firstUpdated() {
    const container = this.shadowRoot?.getElementById('cy-container');
    if (!container) return;

    this.cy = cytoscape({
      container,
      style: this.getBaseStyle(),
      layout: { name: 'preset', fit: false },
      minZoom: 0.1,
      maxZoom: 10,
      wheelSensitivity: 1,
      boxSelectionEnabled: false,
    });

    this.cy.on('render', () => this.renderHtmlLabels());
    // Re-grid workspace blocks when a glyph layout stops (N3): a cose launched
    // on a pre-prune graph state animates after placement; layoutstop is the
    // rest state, and the fit below must measure the gridded bounds.
    this.cy.on('layoutstop', () => {
      if (layoutRegistry.glyphsOnlyFor(layoutRegistry.getForScope($layoutScope.get()))) {
        layoutRegistry.placeWorkspaceGrid(this.cy!);
      }
    });
    // After any layout, settle into the legible zoom window and re-center (§G.2).
    this.cy.on('layoutstop', () => this.settleView());
    // A host that sizes after init (grid cell, split pane) would otherwise leave
    // the content fit to the wrong box — re-fit on every real resize.
    this.#resizeSettle = createThrottled(() => {
      this.cy?.resize();
      this.settleView();
    }, 120);
    this.#resizeObserver = new ResizeObserver(() => this.#resizeSettle?.run());
    this.#resizeObserver.observe(container);
    this.#viewportPublish = createThrottled(() => {
      const vp = { x: this.cy!.pan().x, y: this.cy!.pan().y, zoom: this.cy!.zoom() };
      $viewport.set(vp);
      persistViewport(() => vp);
      // Apply LOD based on zoom level
      this.applyLOD(vp.zoom);
    }, 100);
    this.cy.on('viewport', () => this.#viewportPublish?.run());

    // Click: select + center + open detail drawer
    this.cy.on('tap', 'node', (evt) => {
      const node = evt.target;
      const id = node.id();
      if (node.hasClass('workspace')) {
        if (evt.originalEvent?.shiftKey) this.toggleMultiSelect(id);
        else {
          $selectedNodeId.set(id);
          setWorkspaceSelection([id]);
          setWorkspaceFocus(id);
        }
        return;
      }
      if (evt.originalEvent?.shiftKey) {
        this.toggleMultiSelect(id);
      } else {
        $selectedNodeId.set(id);
        setWorkspaceSelection([id]);
        const term = node.data('term') || id;
        send({ type: 'focus.set', term });
      }
    });

    // Click on background: deselect
    this.cy.on('tap', (evt) => {
      if (evt.target === this.cy) {
        $selectedNodeId.set(null);
        $selectedEdgeId.set(null);
        setWorkspaceSelection([]);
        this.closeContextMenu();
      }
    });

    // Tap on edge: select and open drawer
    this.cy.on('tap', 'edge', (evt) => {
      const edge = evt.target;
      const source = edge.data('source');
      const target = edge.data('target');
      const key = `${source}->${target}`;
      $selectedEdgeId.set(key);
      $selectedNodeId.set(null);
      setWorkspaceSelection([]);
    });

    // Double-click: focus term or toggle fold on workspace compound nodes
    this.cy.on('dblclick', 'node', (evt) => {
      const node = evt.target;
      if (node.hasClass('workspace')) {
        const hasChildren =
          node.children?.().filter((n: any) => n.data('parent') === node.id()).length ?? 0;
        if (hasChildren > 0) {
          toggleCollapsed(node.id());
          return;
        }
        setWorkspaceFocus(node.id());
        eventBus.emit('overlay:open', { id: 'explain', ref: node.id() });
        return;
      }
      const term = node.data('term') || node.id();
      $focusTerm.set(term);
      send({ type: 'focus.set', term });
    });

    // Right-click: context menu
    this.cy.on('cxttap', 'node', (evt) => {
      evt.originalEvent?.preventDefault();
      const node = evt.target;
      if (node.hasClass('workspace')) {
        setWorkspaceFocus(node.id());
        eventBus.emit('overlay:open', { id: 'block-menu', ref: node.id() });
        return;
      }
      this.contextTarget = node.id();
      const pos = evt.renderedPosition || node.renderedPosition();
      this.contextMenu = { x: pos.x, y: pos.y, nodeId: node.id(), blockRef: blockRefOf(node) };
      this.requestUpdate();
    });

    // Hover popover (500ms delay): the explain model of the hovered node's block
    this.cy.on('mouseover', 'node', (evt) => {
      const node = evt.target;
      const ref = blockRefOf(node);
      if (!ref) return;
      this.popoverTimer = setTimeout(() => {
        const pos = node.renderedPosition();
        this.nodePopover = { x: pos.x, y: pos.y, ref };
        this.requestUpdate();
      }, 500);
    });

    this.cy.on('mouseout', 'node', () => {
      if (this.popoverTimer) clearTimeout(this.popoverTimer);
      this.nodePopover = null;
      this.requestUpdate();
    });

    // Hover popover for an edge: the link itself, and the block it lands on
    this.cy.on('mouseover', 'edge', (evt) => {
      const edge = evt.target;
      // Engine edges carry a generated cytoscape id; their key is the endpoint pair.
      const link = linkRefFor(narsBackend, edgeKey(edge.data('source'), edge.data('target')));
      if (!link) return;
      this.popoverTimer = setTimeout(() => {
        const pos = edge.midpoint();
        this.nodePopover = { x: pos.x, y: pos.y, link };
        this.requestUpdate();
      }, 500);
    });

    this.cy.on('mouseout', 'edge', () => {
      if (this.popoverTimer) clearTimeout(this.popoverTimer);
      this.nodePopover = null;
      this.requestUpdate();
    });

    const initialDelta = evaluateLens();
    clearNodeStyles(this.cy);
    applyDelta(this.cy, initialDelta);
  }

  override render() {
    const meta = $graphMeta.get();
    return html`
      <s-ambient-layer></s-ambient-layer>
      <div id="cy-container" tabindex="0" @click=${this.closeContextMenu}></div>
      ${meta?.truncated ? html`<div class="warning">▼ ${meta.totalHidden} lower-priority concepts hidden</div>` : ''}
      ${this.hiddenBodies > 0 ? html`<div class="warning budget">▼ ${this.hiddenBodies} node bodies over budget — zoom for detail</div>` : ''}
      ${Array.from(this.htmlLabels.values()).map(
        (d) => html`<div
            class="html-label block-label"
            style="left:${d.x}px;top:${d.y}px;width:${d.width}px;height:${d.height}px"
            data-tier=${d.tier}
          >
            <s-node-body
              style="width:100%;height:100%"
              .ref=${d.id}
              .tier=${d.tier}
              .depth=${this.embedDepth + 1}
            ></s-node-body>
          </div>`
      )}
      ${
        this.nodePopover
          ? html`<graph-popover
              style="left:${this.nodePopover.x}px;top:${this.nodePopover.y}px"
              .ref=${this.nodePopover.ref ?? ''}
              .link=${this.nodePopover.link ?? ''}
            ></graph-popover>`
          : ''
      }
      ${
        this.contextMenu
          ? html`
        <div class="context-menu" style="left:${this.contextMenu.x}px;top:${this.contextMenu.y}px">
          <button class="context-item" @click=${this.contextFocus}>Focus Term</button>
          ${
            this.contextMenu.blockRef
              ? html`<button class="context-item" @click=${this.contextOpenBlock}>
                  Open in Notebook
                </button>`
              : ''
          }
          <button class="context-item" @click=${this.contextPin}>Pin to Selection</button>
          <button class="context-item" @click=${this.contextHide}>Hide</button>
          <div class="context-divider"></div>
          <button class="context-item" @click=${this.contextCopy}>Copy Term</button>
        </div>
      `
          : ''
      }
      <graph-minimap></graph-minimap>
      ${this.legendOpen ? html`<graph-legend></graph-legend>` : ''}
    `;
  }

  private layoutHandler = (layoutName: string) => {
    if (!this.cy) return;
    layoutRegistry.runLayout(this.cy, layoutName, { fit: false });
  };

  private zoomIn = () => this.zoomBy(1.3);

  private zoomOut = () => this.zoomBy(1 / 1.3);

  private zoomBy = (factor: number) => {
    if (!this.cy) return;
    this.cy.zoom({
      level: this.cy.zoom() * factor,
      renderedPosition: { x: this.cy.width() / 2, y: this.cy.height() / 2 },
    });
  };

  private fitGraph = () => this.settleView('fit');

  /** Elements eligible to fit against: visible, and admitted by the active layer. */
  private visibleElements(cy: Core) {
    const layer = $graphLayer.get();
    return cy
      .elements()
      .filter((el) => !el.hasClass('hidden') && layerVisible(el.hasClass('workspace'), layer));
  }

  /**
   * Auto-fit to the visible content, then settle the zoom under the current fit
   * policy (default: clamp into the legible window, §G.2, so the view is centered
   * and never settles tiny), and re-apply the label LOD for the resulting zoom.
   * Runs after every layout, on `Fit`, and whenever the policy changes.
   */
  private settleView = (policy: GraphFit = $graphFit.get()) => {
    if (!this.cy) return;
    const cy = this.cy;
    const eles = this.visibleElements(cy);
    if (eles.empty()) cy.fit(undefined, FIT_PADDING);
    else cy.fit(eles, FIT_PADDING);
    const count = eles.nodes().length || cy.nodes().length;
    const zoom = settleZoom(cy.zoom(), count, cy.width() * cy.height(), policy);
    if (Math.abs(zoom - cy.zoom()) > 1e-3) {
      cy.zoom({ level: zoom, renderedPosition: { x: cy.width() / 2, y: cy.height() / 2 } });
    }
    // A legible lift zooms around the viewport centre, which can strand the
    // content offscreen when the layout spread is asymmetric — re-centre on
    // the fitted content so the lift only crops symmetrically.
    if (!eles.empty()) cy.center(eles);
    this.applyLOD(cy.zoom());
  };

  private panTo = ({ x, y }: { x: number; y: number }) => {
    if (!this.cy) return;
    const zoom = this.cy.zoom();
    this.cy.pan({
      x: this.cy.width() / 2 - x * zoom,
      y: this.cy.height() / 2 - y * zoom,
    });
  };

  private searchGraph = (query: string) => {
    if (!this.cy || !query.trim()) return;
    const needle = query.toLowerCase();
    const match = this.cy.nodes().filter((n) =>
      String(n.data('term') ?? n.data('label') ?? n.id())
        .toLowerCase()
        .includes(needle)
    );
    const node = match[0];
    if (!node) return;
    this.cy.animate({ center: { eles: node }, zoom: Math.max(this.cy.zoom(), 1.2), duration: 250 });
    this.highlightNode(node);
  };

  private contextOpenBlock() {
    const ref = this.contextMenu?.blockRef;
    this.closeContextMenu();
    if (ref) revealBlock(ref);
  }

  private toggleMultiSelect(id: string) {
    const selected = new Set($selectedNodeIds.get());
    if (selected.has(id)) {
      selected.delete(id);
    } else {
      selected.add(id);
    }
    setWorkspaceSelection(selected);
    // Also keep single selection in sync
    if (selected.size === 1) {
      $selectedNodeId.set(selected.values().next().value ?? null);
    } else if (selected.size === 0) {
      $selectedNodeId.set(null);
    }
  }

  private closeContextMenu() {
    this.contextMenu = null;
    this.contextTarget = null;
  }

  private contextFocus() {
    if (this.contextTarget) {
      $selectedNodeId.set(this.contextTarget);
      const term = $graphNodes.get().get(this.contextTarget)?.term ?? this.contextTarget;
      send({ type: 'focus.set', term });
    }
    this.closeContextMenu();
  }

  private contextPin() {
    if (this.contextTarget) {
      const ids = new Set($selectedNodeIds.get());
      ids.add(this.contextTarget);
      setWorkspaceSelection(ids);
    }
    this.closeContextMenu();
  }

  private contextHide() {
    if (this.contextTarget) {
      const nodes = new Map($graphNodes.get());
      nodes.delete(this.contextTarget);
      $graphNodes.set(nodes);
    }
    this.closeContextMenu();
  }

  private contextCopy() {
    if (this.contextTarget) {
      const nd = $graphNodes.get().get(this.contextTarget);
      if (nd?.term) navigator.clipboard.writeText(nd.term).catch(() => {});
    }
    this.closeContextMenu();
  }

  /**
   * Label level-of-detail (§G.3): a node shows its label when its importance,
   * amplified by zoom, clears the threshold, so a dense or zoomed-out graph shows
   * only the labels that matter. Workspace nodes progress through glyph → label →
   * card → full tiers; engine nodes use glyph → label. Edges thin out when far.
   */
  private applyLOD(zoom: number) {
    if (!this.cy) return;
    const cy = this.cy;
    // Rank-budget the labels by importance so a dense canvas cannot collide (§G.3).
    const engineNodes = cy
      .nodes()
      .filter((n) => !n.hasClass('workspace') && !n.hasClass('html-enabled'));
    const cutoff = labelCutoff(
      engineNodes.map((n) => Number(n.data('priority') ?? 0.5)),
      zoom
    );
    cy.batch(() => {
      for (const node of cy.nodes()) {
        const importance = Number(node.data('priority') ?? 0.5);
        const isWorkspace = node.hasClass('workspace');
        const tier = getLoDTier(zoom, importance, isWorkspace);

        if (isWorkspace) {
          // Workspace nodes: manage label visibility and HTML body via tier
          const showLabel = tier === 'label' || tier === 'card';
          node.style('label', showLabel ? shortLabel(String(node.data('label') ?? ''), 26) : '');
          // Toggle html-enabled class for card/full tiers
          if (showsHtmlBody(zoom, importance, true)) {
            if (!node.hasClass('html-enabled')) node.addClass('html-enabled');
          } else {
            if (node.hasClass('html-enabled')) node.removeClass('html-enabled');
          }
        } else {
          // Engine nodes: glyph → label only
          const show =
            !node.hasClass('html-enabled') && showsLabel(importance, zoom) && importance >= cutoff;
          node.style('label', show ? shortLabel(String(node.data('label') ?? ''), 30) : '');
        }
      }
      cy.edges().style('width', zoom >= this.LOD_EDGE_THIN_ZOOM ? 1.5 : 0.5);
    });
  }

  private getBaseStyle(): any[] {
    return [
      { selector: 'node.hidden, edge.hidden', style: { display: 'none' } },
      {
        selector: 'node',
        style: {
          label: 'data(label)',
          'text-valign': 'center',
          'text-halign': 'center',
          color: theme.colors.textPrimary,
          'text-outline-width': 2,
          'text-outline-color': theme.colors.void,
          'font-size': '12px',
          'min-zoomed-font-size': '9px',
          'font-family': 'JetBrains Mono, monospace',
          'transition-property': LOD_TRANSITION.property,
          'transition-duration': LOD_TRANSITION.duration,
          'transition-timing-function': LOD_TRANSITION.easing,
        },
      },
      { selector: 'node.html-enabled', style: { label: '' } },
      {
        selector: 'edge',
        style: {
          width: 1.5,
          'line-color': theme.colors.borderDefault,
          'target-arrow-color': theme.colors.borderDefault,
          'target-arrow-shape': 'triangle',
          'curve-style': 'bezier',
          opacity: 0.3,
        },
      },
      {
        selector: 'edge.thread-edge',
        style: {
          'line-color': theme.colors.belief,
          width: 2,
          'line-style': 'dotted',
          'target-arrow-shape': 'none',
          opacity: 0.6,
        },
      },
      {
        selector: 'edge[type="derivation"]',
        style: {
          'line-color': theme.colors.warning,
          'line-style': 'dashed',
          width: 2,
          'target-arrow-shape': 'vee',
          'curve-style': 'unbundled-bezier',
        },
      },
      {
        selector: '.focused',
        style: {
          'border-width': 2,
          'border-color': theme.colors.focusRing,
          'z-index': 999,
        },
      },
      {
        selector: '.selected',
        style: {
          'border-width': 3,
          'border-color': theme.colors.belief,
          'z-index': 998,
        },
      },
      {
        selector: '.multi-selected',
        style: {
          'border-width': 2,
          'border-color': theme.colors.accentMagenta,
          'z-index': 997,
        },
      },
      {
        selector: 'node.workspace',
        style: {
          shape: 'round-rectangle',
          'background-color': theme.colors.panel,
          'background-opacity': 0.92,
          'border-color': theme.colors.borderDefault,
          'border-width': 1,
          width: WORKSPACE_RECT.width,
          height: WORKSPACE_RECT.height,
          padding: '8px',
          opacity: 1,
        },
      },
      {
        selector: 'node.workspace[folded = "true"]',
        style: {
          'border-color': theme.colors.focusRing,
          'border-width': 2,
          'border-style': 'dashed',
          'background-opacity': 0.55,
        },
      },
      {
        selector: 'edge.workspace',
        style: {
          'line-color': theme.colors.borderDefault,
          'target-arrow-color': theme.colors.borderDefault,
          width: 1,
          opacity: 0.35,
        },
      },
    ];
  }

  private renderHtmlLabels() {
    if (!this.cy) return;
    const { labels, hidden } = computeHtmlLabels(this.cy);
    this.htmlLabels = labels;
    this.hiddenBodies = hidden;
    this.requestUpdate();
  }

  private centerOnNode(id: string | null) {
    if (!id || !this.cy) return;
    const node = this.cy.getElementById(id);
    if (!node.length) return;
    this.cy.animate({ center: { eles: node }, zoom: 1.8, duration: 300 });
    this.highlightNode(node);
  }

  private highlightNode(node: cytoscape.NodeSingular) {
    this.cy?.nodes().removeClass('selected');
    node.addClass('selected');
    setTimeout(() => {
      node.removeClass('selected');
    }, 1500);
  }

  private savePositions() {
    const positions = new Map<string, { x: number; y: number }>();
    if (this.cy)
      this.cy.nodes().forEach((n) => {
        positions.set(n.id(), n.position());
      });
    return positions;
  }

  private restorePositions(positions: Map<string, { x: number; y: number }>) {
    if (!this.cy) return;
    this.cy.nodes().forEach((n) => {
      const pos = positions.get(n.id());
      if (pos) n.position(pos);
    });
  }

  /**
   * Layer, filter and capability narrow what is shown. Expressed as one class on
   * the elements that fall outside — a `display` bypass written per element on
   * every sync costs more than the sync itself, while a class change is only
   * dirtied for the elements whose visibility actually flipped (§Perf).
   */
  private applyGraphFilter() {
    if (!this.cy) return;
    const cy = this.cy;
    const layer = $graphLayer.get();
    const filter = $graphFilter.get();
    const capFilter = $capabilityFilter.get();
    const elements = cy.elements();
    const workspace = elements.filter((el) => el.hasClass('workspace'));
    const concepts = cy.nodes().filter((n) => !n.hasClass('workspace'));
    const matchingConcepts =
      filter === 'contradiction'
        ? concepts.filter((n) => n.data('isContradiction') === true)
        : capFilter !== 'all'
          ? concepts.filter((n) => ((n.data('capabilities') as string[]) ?? []).includes(capFilter))
          : concepts;
    const shown = (layerVisible(false, layer) ? matchingConcepts : cy.collection()).union(
      layerVisible(true, layer) ? workspace : cy.collection()
    );
    elements.not(shown).addClass('hidden');
    shown.removeClass('hidden');
    // HTML bodies are DOM overlays, not Cytoscape elements: re-derive them so a
    // node the layer just hid cannot leave its card painted on the canvas.
    this.renderHtmlLabels();
  }

  private restoreViewport(vp: { x: number; y: number; zoom: number }) {
    this.viewportSync?.restoreViewport(vp);
  }

  private restoreLensViewport() {
    this.viewportSync?.restoreLensViewport();
  }

  private syncGraph(): void {
    this.syncFrame.schedule();
  }

  private applyGraphSync(): void {
    if (!this.cy) return;
    const cy = this.cy;
    const nodes = $graphNodes.get();
    const edges = $graphEdges.get();
    const oldPositions = this.savePositions();
    const graphFilter = $graphFilter.get();

    cy.batch(() => {
      const currentIds = new Set(
        cy
          .nodes()
          .filter((n) => !n.hasClass('workspace'))
          .map((n) => n.id())
      );

      for (const [nodeId, nd] of nodes) {
        const el = currentIds.has(nodeId) ? cy.getElementById(nodeId) : null;
        const label = typeof nd.label === 'string' ? nd.label : (nd.term ?? nodeId);
        if (el) {
          el.data({ ...nd, label });
        } else {
          const data = {
            id: nodeId,
            color: theme.colors.belief,
            term: nd.term,
            nodeType: nd.nodeType,
            priority: nd.priority,
            confidence: nd.confidence,
            truth: nd.truth,
            isContradiction: nd.isContradiction,
            label,
            capabilities: nd.capabilities,
          };
          const classes = '';
          cy.add({ group: 'nodes', data, classes });
        }
        const nEl = el ?? cy.getElementById(nodeId);
        nEl.removeClass('html-enabled');
      }

      for (const nid of currentIds) {
        if (!nodes.has(nid)) cy.getElementById(nid).remove();
      }

      const currentEdgeKeys = new Set(
        cy
          .edges()
          .filter((e) => !e.hasClass('workspace'))
          .map((e) => edgeKey(e.data('source'), e.data('target')))
      );
      for (const [key, ed] of edges) {
        if (currentEdgeKeys.has(key)) continue;
        if (!nodes.has(ed.source as string) || !nodes.has(ed.target as string)) continue;
        cy.add({ group: 'edges', data: { ...ed } });
      }
      for (const e of cy.edges().filter((el) => !el.hasClass('workspace'))) {
        const key = edgeKey(e.data('source'), e.data('target'));
        if (!edges.has(key)) e.remove();
      }

      this.restorePositions(oldPositions);
      layoutConversationThread(cy, $chatMessages.get());
      const delta = evaluateLens();
      clearNodeStyles(cy);
      applyDelta(cy, delta);
      // Workspace layer first: the filter must see the nodes it is hiding
      // (a newly added workspace block would otherwise stay visible/overlaid).
      this.syncWorkspaceLayer(cy);
      this.applyGraphFilter();
    });

    // Update multi-select styles
    cy.nodes().removeClass('multi-selected');
    const selectedIds = $selectedNodeIds.get();
    for (const id of selectedIds) {
      const node = cy.getElementById(id);
      if (node.length) node.addClass('multi-selected');
    }

    const currentNodeCount = cy.nodes().length;
    const isFirstLayout = currentNodeCount <= 1;
    const topologyChanged = layoutRegistry.shouldRelayout(this.prevNodeCount, currentNodeCount);
    this.prevNodeCount = currentNodeCount;

    if (isFirstLayout || topologyChanged) {
      layoutRegistry.runLayout(cy, layoutRegistry.getForScope($layoutScope.get()), {
        fit: isFirstLayout,
      });
    }

    this.reactToFocus();
  }

  /**
   * Apply incremental WorkspaceOps with animation (§P2.1).
   * Each op is applied to Cytoscape with enter/exit/move animations.
   */
  applyWorkspaceOps(ops: readonly WorkspaceOp[]): void {
    if (!this.cy || ops.length === 0) return;

    const cy = this.cy;
    cy.batch(() => {
      for (const op of ops) {
        switch (op.op) {
          case 'block.add': {
            const block = op.block;
            const data = {
              id: block.id,
              color: theme.colors.belief,
              term: block.text ?? block.title ?? block.id,
              nodeType: 'workspace',
              priority: 0.5,
              confidence: 1,
              isContradiction: false,
              label: block.title ?? block.kind,
              html: undefined,
              capabilities: undefined,
            };
            cy.add({ group: 'nodes', data, classes: 'workspace html-enabled' });
            // Animate enter
            const node = cy.getElementById(block.id);
            node.style('opacity', 0);
            node.animate({ style: { opacity: 1 } }, { duration: 300, easing: 'ease-out' });
            break;
          }
          case 'block.patch': {
            const node = cy.getElementById(op.id);
            if (node.length) {
              node.data(op.patch);
              // Visual feedback for patch
              node.flashClass('patched', 200);
            }
            break;
          }
          case 'block.remove': {
            const node = cy.getElementById(op.id);
            if (node.length) {
              // Animate exit
              node.animate({ style: { opacity: 0 } }, { duration: 200, easing: 'ease-in' });
              setTimeout(() => node.remove(), 200);
            }
            break;
          }
          case 'link.add': {
            const link = op.link;
            if (cy.getElementById(link.source).length && cy.getElementById(link.target).length) {
              cy.add({ group: 'edges', data: { ...link } });
              const edge = cy.edges(`[source="${link.source}"][target="${link.target}"]`).last();
              edge.style('opacity', 0);
              edge.animate({ style: { opacity: 0.45 } }, { duration: 300, easing: 'ease-out' });
            }
            break;
          }
          case 'link.remove': {
            const parts = op.id.split('->');
            const source = parts[0];
            const target = parts[1]?.split(':')[0];
            if (source && target) {
              const edge = cy.edges(`[source="${source}"][target="${target}"]`);
              if (edge.length) {
                edge.animate({ style: { opacity: 0 } }, { duration: 200, easing: 'ease-in' });
                setTimeout(() => edge.remove(), 200);
              }
            }
            break;
          }
          case 'roots.set':
            // Roots order change - trigger relayout
            layoutRegistry.runLayout(cy, layoutRegistry.getForScope($layoutScope.get()), {
              fit: false,
              animate: true,
              animationDuration: 500,
            });
            break;
        }
      }
      this.syncWorkspaceLayer(cy);
      this.applyGraphFilter();
    });
  }

  /**
   * Centre/highlight a focus that arrived from outside the viewport — a ToC row,
   * the block menu, related blocks, a URL link (§2.5). The Graph twin of the
   * Notebook's `scrollIntoView`; a focus that equals the live selection is
   * already centred by the selection watch, so it is only recorded.
   */
  private reactToFocus() {
    const focusRef = $focus.get();
    if (focusRef === MIND_FOCUS) return;
    const focusKeyStr = focusRef.kind === 'mind' ? 'mind' : focusKey(focusRef);
    if (focusKeyStr === this.focusedRef) return;
    this.focusedRef = focusKeyStr;
    // Attend the focus at full weight
    attendFocus(focusRef, 'focus', 1.0);
    // Center on the node if it's a workspace block
    const blockId = focusRefId(focusRef);
    if (blockId && blockId !== $selectedNodeId.get()) {
      this.centerOnNode(blockId);
    }
  }

  /** Watch the UI.17 focus atom and react to changes. */
  private watchFocus() {
    this.watchWith($focus, () => this.reactToFocus());
  }

  /**
   * Project the WorkspaceGraph (§2.1) as an additive Cytoscape layer. Concept
   * nodes/edges keep their ids and lifecycle; workspace blocks/links diff in by
   * id under the `workspace` class, so the conversation is navigable as a graph
   * with no reasoning backend attached. Section/heading/turn blocks with `children`
   * become compound parents so containment reads as spatial clustering; folded
   * containers hide their children.
   */
  private syncWorkspaceLayer(cy: Core) {
    const { nodes, edges } = projectWorkspaceGraph($workspaceGraph.get());
    const folded = $collapsedBlocks.get();

    // Remove styles from existing workspace nodes/edges
    cy.$('.workspace').removeStyle('background-color opacity width height border-width');

    const existing = new Map(
      cy.$('.workspace').map((el): [string, cytoscape.SingularElementArgument] => [el.id(), el])
    );

    // Only a node that another node nests under holds children to fold.
    const compoundParents = new Set(
      [...nodes.values()].flatMap((n) => (n.parent === undefined ? [] : [n.parent]))
    );

    for (const [id, data] of nodes) {
      const isFolded = folded.has(id);

      const nodeData = {
        ...data,
        // Cytoscape compound parent
        parent: data.parent,
        // Fold state for styling
        folded: isFolded,
      };

      const el = existing.get(id);
      if (el) {
        el.data(nodeData);
        if (el.isNode() && !el.hasClass('html-enabled')) el.addClass('html-enabled');
        // Update compound parent
        if (el.isNode() && data.parent !== undefined) {
          el.move({ parent: data.parent });
        }
      } else {
        cy.add({ group: 'nodes', data: nodeData, classes: 'workspace html-enabled' });
      }
    }

    // Remove nodes that no longer exist
    for (const [id, el] of existing) {
      if (el.isNode() && !nodes.has(id)) el.remove();
    }

    // Handle edges
    const existingEdges = new Map(
      cy.$('edge.workspace').map((el): [string, cytoscape.SingularElementArgument] => [el.id(), el])
    );
    for (const [id, data] of edges) {
      if (existingEdges.has(id)) continue;
      if (!nodes.has(data.source) || !nodes.has(data.target)) continue;
      cy.add({ group: 'edges', data, classes: 'workspace' });
    }
    for (const [id, el] of existingEdges) {
      if (!edges.has(id)) el.remove();
    }

    // Apply fold state: hide children of folded compound nodes
    for (const parentId of compoundParents) {
      const isFolded = folded.has(parentId);
      const children = cy.nodes(`[parent="${parentId}"]`);
      if (isFolded) {
        children.style('display', 'none');
        // Also hide edges connected to hidden children
        children.connectedEdges().style('display', 'none');
      } else {
        children.style('display', 'element');
        children.connectedEdges().forEach((e) => {
          if (nodes.has(e.data('source')) && nodes.has(e.data('target'))) {
            e.style('display', 'element');
          }
        });
      }
    }

    // Grid-place workspace blocks under glyphs-only concept layouts (N3):
    // syncs land between relayouts (late projection arrival), so the strip is
    // re-applied here — zero workspace–workspace overlap at every rest state.
    // Deterministic preset layouts (conversation/reasoning) keep their positions.
    if (layoutRegistry.glyphsOnlyFor(layoutRegistry.getForScope($layoutScope.get()))) {
      layoutRegistry.placeWorkspaceGrid(cy);
    }
  }
}
