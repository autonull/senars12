import { css, html } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { Vector3 } from 'three';
// Dynamic import SpaceGraphJS (source-level via Vite alias)
// Import the class module directly, not the package barrel: the barrel also
// re-exports `VisionSystem`, whose analyzer pulls `child_process`/`fs`/`path`.
// Vite externalizes those for the browser, and the resulting module error aborts
// the whole entry bundle (3D viewport never registers). Only `SpaceGraph` is
// needed here.
import { SpaceGraph } from 'spacegraphjs/SpaceGraph';
import {
  AccessibilityLayer,
  type AccessibleEdge,
  type AccessibleItem,
} from 'spacegraphjs/a11y/AccessibilityLayer';

let LODPlugin: any = null;
let ZoomBandsPlugin: any = null;
let ZoomUIPlugin: any = null;
async function loadLODPlugin() {
  if (!LODPlugin) {
    const mod = await import('spacegraphjs/plugins/LODPlugin');
    LODPlugin = mod.LODPlugin;
  }
  return LODPlugin;
}
async function loadZoomBandsPlugin() {
  if (!ZoomBandsPlugin) {
    const mod = await import('spacegraphjs/plugins/ZoomBandsPlugin');
    ZoomBandsPlugin = mod.ZoomBandsPlugin;
  }
  return ZoomBandsPlugin;
}
async function loadZoomUIPlugin() {
  if (!ZoomUIPlugin) {
    const mod = await import('spacegraphjs/plugins/ZoomUIPlugin');
    ZoomUIPlugin = mod.ZoomUIPlugin;
  }
  return ZoomUIPlugin;
}

import { BaseComponent } from '../core/base-component';
import { GraphRenderer } from '../core/graph-renderer';
import {
  $activeLens,
  $capabilityFilter,
  $cognitiveMetrics,
  $focus,
  $graphEdges,
  $graphFilter,
  $graphMeta,
  $graphNodes,
  $layoutScope,
  $lensViewport,
  $selectedEdgeId,
  $selectedNodeId,
  $selectedNodeIds,
  $telemetry,
  $viewport,
  $workspaceGraph,
  applyWorkspaceOps,
  coalesce,
  evaluateLens,
  eventBus,
  mountTestApi,
  projectWorkspaceGraph,
  setWorkspaceFocus,
  setWorkspaceSelection,
  workspaceGridAnchor,
  workspaceGridPositions,
} from '../core/index';
import { $agentBudget, $agentRuns } from '../core/store';
import {
  buildTraceGraph,
  dimTraceGraph,
  type TraceGraph,
  type TracePayload,
} from '../core/trace-graph';
import { focus, focusRefId } from '../framework/coordinates';
import { $focusStack } from '../kernel/state';
import { nodeKind } from '../utils/kind-cluster';
import { layoutRegistry } from '../utils/layout-registry';
import { theme } from '../utils/theme';
import { createViewportSync, persistViewport } from '../utils/viewport-utils';
import { edgePairCounts, edgePairKey, edgeRenderSpec } from './edge-bundling';
import { lassoPathData, lassoSelect, peekLens, type Point, type PeekLens, type ScreenNode } from './graph-peek';
import type { MinimapSnapshot } from './minimap-model';
import {
  applyDelta,
  applyFocusOverlay,
  checkUnsupportedChannels,
  clearNodeStyles,
  focusNeighborhood,
  glyphNodeType,
  grayEdgeData,
  spaceGraphTheme,
  telemetryOverlay,
  workspaceCardStyle,
  workspaceNodeSpec,
} from './adapter-3d';

const MAX_TRACE_OVERLAYS = 2;
/** Symmetric framing insets keep pinned cards clear of the floating HUD. */
const FIT_INSETS = { top: 56, right: 24, bottom: 24, left: 24 };

interface NodeSpec3D {
  id: string;
  type: string;
  label?: string;
  position?: [number, number, number];
  data?: Record<string, unknown>;
}

interface EdgeSpec3D {
  id: string;
  source: string;
  target: string;
  type?: string;
  data?: Record<string, unknown>;
}

const CHAT_NODE_STYLE = {
  shape: 'round-rectangle',
  'border-color': theme.colors.accentCyan,
  'border-width': 1.5,
};

@customElement('spacegraph-viewport')
export class SpaceGraphViewport extends BaseComponent {
  static override styles = css`
    :host { display: block; position: relative; flex: 1; background: var(--colors-semantic-bg-base); min-height: 0; }
    #sg-container { width: 100%; height: 100%; position: relative; }
    .warning { position: absolute; bottom: 8px; left: 8px; background: rgba(255, 176, 0, 0.1); border-left: 2px solid var(--colors-primitive-warning); padding: 4px 8px; font-family: var(--typography-fontFamilies-data); font-size: 0.65rem; color: var(--colors-primitive-warning); pointer-events: none; }
    .tooltip { position: absolute; background: var(--colors-semantic-bg-panel-solid); border: 1px solid var(--colors-semantic-border-default); border-radius: var(--borderRadius-component-panel); padding: var(--spacing-scale-2) var(--spacing-scale-3); font-family: var(--typography-fontFamilies-data); font-size: var(--typography-scale-xs); color: var(--colors-semantic-text-primary); pointer-events: none; z-index: var(--zIndex-layers-popover); box-shadow: 0 4px 12px rgba(0,0,0,0.3); white-space: nowrap; transform: translate(-50%, -100%); margin-top: -8px; }
    .tooltip-row { display: flex; justify-content: space-between; gap: var(--spacing-scale-4); }
    .tooltip-label { color: var(--colors-semantic-text-muted); }
    .tooltip-value { color: var(--colors-semantic-text-primary); font-variant-numeric: tabular-nums; }
    .tooltip-divider { height: 1px; background: var(--colors-semantic-border-subtle); margin: var(--spacing-scale-1) 0; }
    .peek-lens { position: absolute; border-radius: 50%; pointer-events: none; overflow: hidden; z-index: 6;
      border: 1px solid var(--colors-semantic-accent-primary); background: var(--colors-semantic-bg-panel-solid);
      box-shadow: 0 6px 20px rgba(0,0,0,0.45); transform: translate(-50%, -50%); }
    .peek-item { position: absolute; padding: 2px 4px; border-radius: 3px; overflow: hidden; white-space: nowrap;
      font-family: var(--typography-fontFamilies-data); font-size: 10px;
      background: var(--colors-semantic-bg-panel-solid); border: 1px solid var(--colors-semantic-border-default);
      color: var(--colors-semantic-text-primary); }
    .peek-item[data-contradiction='true'] { border-color: var(--colors-primitive-warning); }
    .lasso { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; z-index: 6; }
    .lasso path { fill: var(--colors-semantic-accent-primary-subtle); stroke: var(--colors-semantic-accent-primary);
      stroke-width: 1.5; stroke-dasharray: 4 3; }
  `;

  public sg: InstanceType<typeof SpaceGraph> | null = null;
  /** Recent derivation traces, newest last; older ones stay dimmed for comparison. */
  private traceOverlays: TraceGraph[] = [];
  private traceGeneration = 0;
  private mounted = { current: false };
  private viewportSync: ReturnType<typeof createViewportSync> | null = null;
  @state() private tooltip: { x: number; y: number; content: string } | null = null;
  private tooltipTimer: ReturnType<typeof setTimeout> | null = null;
  private prevNodeCount = 0;
  private readonly pendingClicks: string[] = [];
  /**
   * Camera ownership (Batch 20, G1): until the user (or a programmatic
   * focus/trace) takes the camera, every relayout reframes the whole graph —
   * the streamed-in graph grows past any one-shot first fit, which is how the
   * default paint ended up clipped at the left edge on an untouched camera.
   */
  private userOrbited = false;
  private telemetry = false;
  private a11y: AccessibilityLayer | null = null;
  @state() private peek: PeekLens | null = null;
  @state() private lassoPath: Point[] = [];
  private peekArmed = false;
  private lassoArmed = false;
  private lassoDrag = false;
  private readonly minimapFrame = coalesce(() => this.emitMinimapSnapshot());
  private readonly togglePeek = (): void => {
    this.peekArmed = !this.peekArmed;
    if (!this.peekArmed) this.peek = null;
  };
  private readonly toggleLasso = (): void => {
    this.lassoArmed = !this.lassoArmed;
    if (!this.lassoArmed) this.lassoPath = [];
  };
  private readonly selectFromMinimap = ({ id }: { id: string }): void => {
    $selectedNodeId.set(id);
    setWorkspaceSelection([id]);
    this.sg?.focusNode(id, 100, 0.4);
  };
  private readonly toggleTelemetry = (): void => {
    this.telemetry = !this.telemetry;
    if (!this.telemetry) this.clearTelemetry();
    else this.syncTelemetry();
  };
  private clearTelemetry(): void {
    if (!this.sg) return;
    for (const id of [...this.sg.graph.nodes.keys()]) {
      if (id.startsWith('telemetry:')) this.sg.removeNode(id);
    }
    for (const id of [...this.sg.graph.edges.keys()]) {
      if (id.startsWith('telemetry:')) this.sg.removeEdge(id);
    }
  }
  private syncTelemetry(): void {
    if (!this.telemetry || !this.sg) return;
    this.clearTelemetry();
    const metrics = $cognitiveMetrics.get();
    const budget = $agentBudget.get();
    const overlay = telemetryOverlay({
      derivationRate: metrics?.derivationsPerSec ?? 0,
      budgetPressure: budget?.budget.pressure ?? 0,
      attentionFlow: $telemetry.get().reasoning_hz.at(-1) ?? 0,
      runActive: $agentRuns.get().some((run) => run.status === 'running'),
    });
    for (const node of overlay.nodes) this.sg.addNode(node);
    for (const edge of overlay.edges) this.sg.addEdge(edge);
    this.showUnsupportedWarning(overlay.unsupported);
  }
  /** A burst of store notifications is one sync per frame, not one per message. */
  private readonly syncFrame = coalesce(() => this.applyGraphSync());
  @state() private unsupportedChannelsWarning: string | null = null;

  override connectedCallback() {
    super.connectedCallback();
    activeSpaceGraphViewport = this;

    // Initialize viewport sync utility
    this.viewportSync = createViewportSync(() => this.sg, this.mounted, true);

    const renderer = new GraphRenderer(this.watchWith.bind(this), {
      syncGraph: () => this.syncGraph(),
      applyLens: () => {
        const sg = this.sg;
        if (!sg) return;
        clearNodeStyles(sg);
        const delta = evaluateLens();
        const isEdge = (id: string) => $graphEdges.get().has(id);
        const unsupported = checkUnsupportedChannels(delta, isEdge);
        this.showUnsupportedWarning(unsupported);
        applyDelta(
          {
            getNode: sg.getNode.bind(sg),
            getEdge: sg.getEdge.bind(sg),
            updatePosition: (id, pos) => this.updatePosition(id, pos),
          },
          delta
        );
        this.viewportSync?.restoreLensViewport();
      },
      applyGraphFilter: () => this.applyGraphFilter(),
      applyWorkspaceOps: (ops) => {
        $workspaceGraph.set(applyWorkspaceOps($workspaceGraph.get(), ops));
        this.syncGraph();
      },
      restoreViewport: (vp) => this.viewportSync?.restoreViewport(vp),
      centerOnNode: (id) => this.centerOnNode(id),
    });
    renderer.connect();
    this.watchWith($focus, () => this.syncFrame.schedule());
    eventBus.on('graph:layout', this.layoutHandler);
    eventBus.on('theme:change', this.applyTheme);
    eventBus.on('graph:fit', this.fitGraph);
    eventBus.on('graph:search', this.searchGraph);
    eventBus.on('graph:pan-to', this.panTo);
    eventBus.on('graph:node-select', this.selectFromMinimap);
    eventBus.on('graph:zoom-in', this.zoomIn);
    eventBus.on('graph:zoom-out', this.zoomOut);
    eventBus.on('graph:peek-toggle', this.togglePeek);
    eventBus.on('graph:lasso-toggle', this.toggleLasso);
    eventBus.on('graph:telemetry-toggle', this.toggleTelemetry);
    eventBus.on('derivation:trace', this.traceDerivation);
    mountTestApi('spacegraph', {
      getNodeCount: () => this.sg?.nodeCount ?? 0,
      getEdgeCount: () => this.sg?.edgeCount ?? 0,
      getNodeData: (id: string) => this.sg?.getNode(id)?.data ?? null,
      // Rendered truth is the three.js object position: layout-internal
      // node.position drifts for pinned cards while they render on-grid.
      getNodePosition: (id: string) => {
        const node = this.sg?.getNode(id) as unknown as
          | { position?: unknown; object?: { position?: unknown } }
          | undefined;
        return node?.object?.position ?? node?.position ?? null;
      },
      getEdgeData: (source: string, target: string) =>
        $graphEdges.get().get(`${source}->${target}`) ?? null,
      getAllNodeIds: () => [...(this.sg?.graph.nodes.keys() ?? [])],
      clickNode: (id: string) => {
        if (this.sg) this.sg.events.emit('node:click', { id });
        else this.pendingClicks.push(id);
      },
      clickEdge: (source: string, target: string) => {
        const edge = [...(this.sg?.graph.edges.values() ?? [])].find(
          (e: any) => e.source?.id === source && e.target?.id === target
        );
        this.sg?.events.emit('edge:click', { id: edge?.id ?? `${source}->${target}` });
      },
      focusNode: (id: string) => this.sg?.focusNode(id, 100, 0.4),
      trace: (payload: TracePayload) => this.traceDerivation(payload),
      getTraceNodeIds: () =>
        [...(this.sg?.graph.nodes.keys() ?? [])].filter((id: string) => id.startsWith('trace:')),
      getTraceEdgeLabels: () =>
        [...(this.sg?.graph.edges.values() ?? [])]
          .filter((e: any) => e.id.startsWith('trace:'))
          .map((e: any) => String(e.data?.label ?? ''))
          .filter(Boolean),
      getTraceOverlayCount: () => this.traceOverlays.length,
      setGraphData: (nodes: Map<string, any>, edges: Map<string, any>) => {
        $graphNodes.set(nodes);
        $graphEdges.set(edges);
      },
    });
  }

  override disconnectedCallback() {
    super.disconnectedCallback();
    this.syncFrame.cancel();
    if (activeSpaceGraphViewport === this) activeSpaceGraphViewport = null;
    eventBus.off('graph:layout', this.layoutHandler);
    eventBus.off('theme:change', this.applyTheme);
    eventBus.off('graph:fit', this.fitGraph);
    eventBus.off('graph:search', this.searchGraph);
    eventBus.off('graph:pan-to', this.panTo);
    eventBus.off('graph:node-select', this.selectFromMinimap);
    eventBus.off('graph:zoom-in', this.zoomIn);
    eventBus.off('graph:zoom-out', this.zoomOut);
    eventBus.off('graph:peek-toggle', this.togglePeek);
    eventBus.off('graph:lasso-toggle', this.toggleLasso);
    eventBus.off('graph:telemetry-toggle', this.toggleTelemetry);
    eventBus.off('derivation:trace', this.traceDerivation);
    this.a11y?.dispose();
    this.a11y = null;
    const container = this.shadowRoot?.getElementById('sg-container');
    if (container) {
      container.removeEventListener('pointerdown', this.onContainerPointerDown, true);
      container.removeEventListener('pointermove', this.onContainerPointerMoveCapture, true);
      container.removeEventListener('pointerup', this.onContainerPointerUpCapture, true);
    }
    this.sg?.dispose();
  }

  override async firstUpdated() {
    const container = this.shadowRoot?.getElementById('sg-container');
    if (!container) return;

    // Load and add LODPlugin for level-of-detail rendering with large graphs
    const LODPluginClass = await loadLODPlugin();
    const lodPlugin = new LODPluginClass({
      maxDistance: 3000,
      transitionRange: 500,
      maxVisibleExtent: 5000,
      extentTransitionRange: 1000,
    });

    this.sg = await SpaceGraph.create(container, {
      nodes: [],
      edges: [],
      // Grayscale-first defaults (Batch 21); lens channels repaint coding hues.
      theme: spaceGraphTheme(),
    });

    // Keyboard mirror of every canvas node and edge (P8.2 accessibility).
    const a11yHost = document.createElement('div');
    container.appendChild(a11yHost);
    this.a11y = new AccessibilityLayer(a11yHost, {
      label: 'Graph contents',
      edgeLabel: 'Graph connections',
      onSelect: (id) => {
        setWorkspaceFocus(id);
        $focusStack.set(focus.concept(id));
        $selectedNodeId.set(id);
        this.sg?.focusNode(id, 100, 0.4);
      },
      onEscape: () => {
        $selectedNodeId.set(null);
        setWorkspaceSelection([]);
      },
    });

    // Zoom bands + SpaceGraph's native HUD: Overview / Cluster / Detail with
    // hysteresis so a live graph never flickers between bands.
    const ZoomBands = await loadZoomBandsPlugin();
    const zoomBands = new ZoomBands({
      bands: [
        { id: 'overview', min: 0, max: 0.35, label: 'Overview' },
        { id: 'cluster', min: 0.35, max: 0.7, label: 'Cluster' },
        { id: 'detail', min: 0.7, max: 1, label: 'Detail' },
      ],
      hysteresis: 0.04,
    });
    const ZoomUI = await loadZoomUIPlugin();
    const zoomUI = new ZoomUI({
      showHint: false,
      showLevelIndicator: true,
      levelIndicatorPosition: 'bottom-left',
    });

    // Add plugins (SpaceGraph.create already initializes its default layouts,
    // interaction, physics, ergonomics and LOD plugins).
    await this.sg.pluginManager.use(lodPlugin);
    await this.sg.pluginManager.use(zoomBands);
    await this.sg.pluginManager.use(zoomUI);
    this.sg.render();

    // Register interaction callbacks on nodes
    this.sg.events.on('node:added', (data: { node: any }) => {
      this.setupNodeInteractions(data.node);
    });

    this.sg.events.on('node:updated', (data: { node: any; changes: any }) => {
      this.handleNodeUpdate(data.node, data.changes);
    });

    this.sg.events.on('node:removed', (data: { id: string }) => {
      this.handleNodeRemove(data.id);
    });

    // Handle semantic edge navigation - double-click edge to focus target
    this.sg.events.on('edge:dblclick', (data: { edge: any }) => {
      const targetId = data.edge?.target?.id;
      if (targetId) {
        // Focus the target node in SeNARS
        setWorkspaceFocus(targetId);
        // Also focus in SpaceGraph for visual feedback
        this.sg?.focusNode(targetId, 100, 0.4);
      }
    });

    // Handle node double-click for focus
    this.sg.events.on('node:dblclick', (data: { node: any }) => {
      const nodeId = data.node?.id;
      if (nodeId) {
        setWorkspaceFocus(nodeId);
        this.sg?.focusNode(nodeId, 100, 0.4);
      }
    });

    // Node/edge/background click → shared selection store (2D tap parity).
    // The interaction plugin emits {id} from raycasts and {node}/{edge}
    // from programmatic nodes — accept both shapes. Selection sync must
    // ride these events, not DOM click: canvas clicks bubble to the
    // container, whose old @click clear ran after every node selection.
    this.sg.events.on('node:click', (data: { id?: string; node?: { id: string } }) => {
      const id = data.id ?? data.node?.id;
      if (!id) return;
      $selectedNodeId.set(id);
      setWorkspaceSelection([id]);
    });
    this.sg.events.on('edge:click', (data: { id?: string; edge?: { id: string } }) => {
      const id = data.id ?? data.edge?.id;
      if (!id) return;
      $selectedEdgeId.set(id);
      $selectedNodeId.set(null);
      setWorkspaceSelection([]);
    });
    this.sg.events.on('background:click', () => {
      this.sg?.selection.clear();
      $selectedNodeId.set(null);
      $selectedEdgeId.set(null);
      setWorkspaceSelection([]);
    });
    for (const id of this.pendingClicks.splice(0)) {
      this.sg.events.emit('node:click', { id });
    }

    // Replay current stores into the fresh surface: sync is store-change
    // driven, so a renderer switch after data already landed would otherwise
    // leave SG empty until the next mutation (probe: 178 blocks, 0 SG nodes).
    this.syncGraph();

    // Camera ownership: a real pointer/wheel gesture ends auto-framing (G1).
    const ownCamera = (): void => {
      this.userOrbited = true;
    };
    container.addEventListener('pointerdown', ownCamera, { passive: true });
    container.addEventListener('wheel', ownCamera, { passive: true });

    // Viewport sync from SpaceGraph camera
    this.sg.events.on('camera:change', this.onCameraChange);
    this.sg.events.on('preRender', this.onPreRender);
    container.addEventListener('pointerdown', this.onContainerPointerDown, true);
    container.addEventListener('pointermove', this.onContainerPointerMoveCapture, true);
    container.addEventListener('pointerup', this.onContainerPointerUpCapture, true);
  }

  override render() {
    const meta = $graphMeta.get();
    return html`
            <div id="sg-container" @pointermove=${this.onContainerPointerMove}></div>
            ${this.peek ? html`
        <div class="peek-lens" style="left:${this.peek.x}px;top:${this.peek.y}px;width:${this.peek.radius * 2}px;height:${this.peek.radius * 2}px"
          role="img" aria-label="Hover magnifier">
          ${this.peek.items.map((n) => html`<div class="peek-item" data-contradiction=${String(Boolean(n.contradiction))}
            style="left:${n.px - (this.peek!.x - this.peek!.radius)}px;top:${n.py - (this.peek!.y - this.peek!.radius)}px;width:${n.pw}px;height:${n.ph}px">${n.label}</div>`)}
        </div>` : ''}
            ${this.lassoPath.length > 1 ? html`<svg class="lasso" aria-hidden="true"><path d=${lassoPathData(this.lassoPath)} /></svg>` : ''}
            ${meta?.truncated ? html`<div class="warning">▼ ${meta.totalHidden} lower-priority concepts hidden</div>` : ''}
            ${this.unsupportedChannelsWarning ? html`<div class="warning">${this.unsupportedChannelsWarning}</div>` : ''}
            ${
              this.tooltip
                ? html`
        <div class="tooltip" style="left:${this.tooltip.x}px;top:${this.tooltip.y}px" .innerHTML=${this.tooltip.content}></div>
      `
                : ''
            }
        `;
  }

  private showUnsupportedWarning(channels: string[]): void {
    this.unsupportedChannelsWarning =
      channels.length > 0 ? `Unsupported channels: ${channels.join(', ')}` : null;
  }

  private onPreRender(): void {
    // No-op — Lit reactive updates handle HTML label rendering differently
  }

  private onCameraChange = (camera: { center: [number, number, number]; zoom: number }): void => {
    const vp = { x: camera.center[0], y: camera.center[2], zoom: camera.zoom };
    $viewport.set(vp);
    const lens = $activeLens.get();
    const all = { ...$lensViewport.get(), [lens]: vp };
    $lensViewport.set(all);
    this.minimapFrame.schedule();
  };

  private layoutHandler = (layoutName: string) => {
    if (!this.sg) return;
    layoutRegistry.runSurface(this.sg, layoutName, { animate: true, duration: 1.0 });
  };

  private fitGraph = () => {
    // An explicit Fit is a one-off command, not a mode: stop auto-framing so a
    // later streamed relayout cannot yank the camera back without consent.
    this.userOrbited = true;
    this.sg?.fitView(undefined, 0.3, undefined, { insets: FIT_INSETS });
  };

  private panTo = ({ x, y }: { x: number; y: number }) => this.sg?.center(x, y, 0);

  private emitMinimapSnapshot(): void {
    const sg = this.sg;
    if (!sg) return;
    const target = sg.cameraControls?.target;
    const extent = sg.renderer?.getWorldExtent?.() ?? { width: 600, height: 600 };
    const selectedId = $selectedNodeId.get();
    const snapshot: MinimapSnapshot = {
      nodes: [...sg.graph.nodes.values()].map((n: any) => {
        const p = n.object?.position ?? n.position;
        return {
          id: String(n.id),
          x: Number(p?.x ?? 0),
          y: Number(p?.y ?? 0),
          width: Number(n.data?.width ?? (n.domElement ? 192 : 20)),
          height: Number(n.data?.height ?? (n.domElement ? 64 : 20)),
          dom: Boolean(n.domElement),
          selected: n.id === selectedId,
          contradiction: Boolean(n.data?.isContradiction ?? n.data?.contradiction),
        };
      }),
      edges: [...sg.graph.edges.values()]
        .map((e: any) => ({
          source: typeof e.source === 'string' ? e.source : String(e.source?.id ?? ''),
          target: typeof e.target === 'string' ? e.target : String(e.target?.id ?? ''),
        }))
        .filter((e) => e.source && e.target),
      center: { x: Number(target?.x ?? 0), y: Number(target?.y ?? 0) },
      extent: { width: Math.max(extent.width, 1), height: Math.max(extent.height, 1) },
    };
    eventBus.emit('graph:minimap-snapshot', snapshot);
  }

  private screenNodes(): ScreenNode[] {
    const container = this.shadowRoot?.getElementById('sg-container');
    const sg = this.sg;
    if (!container || !sg) return [];
    const box = container.getBoundingClientRect();
    const camera = sg.camera;
    const selectedId = $selectedNodeId.get();
    const out: ScreenNode[] = [];
    for (const node of sg.graph.nodes.values() as Iterable<any>) {
      const p = node.object?.position ?? node.position;
      const el = node.domElement as HTMLElement | undefined;
      let x: number;
      let y: number;
      let w: number;
      let h: number;
      if (el) {
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height) continue;
        x = r.left - box.left + r.width / 2;
        y = r.top - box.top + r.height / 2;
        w = r.width;
        h = r.height;
      } else {
        const v = new Vector3(Number(p?.x ?? 0), Number(p?.y ?? 0), Number(p?.z ?? 0)).project(camera);
        x = (v.x * 0.5 + 0.5) * box.width;
        y = (-v.y * 0.5 + 0.5) * box.height;
        if (x < -100 || x > box.width + 100 || y < -100 || y > box.height + 100) continue;
        w = 28;
        h = 20;
      }
      out.push({
        id: String(node.id),
        label: String(node.data?.label ?? node.label ?? node.id),
        x,
        y,
        w,
        h,
        selected: node.id === selectedId,
        contradiction: Boolean(node.data?.isContradiction ?? node.data?.contradiction),
      });
    }
    return out;
  }

  private localPoint(e: PointerEvent): Point {
    const rect = this.shadowRoot?.getElementById('sg-container')?.getBoundingClientRect();
    return [e.clientX - (rect?.left ?? 0), e.clientY - (rect?.top ?? 0)];
  }

  private readonly peekFrame = coalesce(() => {
    if (!this.peekArmed || this.lassoDrag) return;
    const rect = this.shadowRoot?.getElementById('sg-container')?.getBoundingClientRect();
    if (!rect) return;
    this.peek = peekLens(this.pointerPos, this.screenNodes(), {
      radius: 96,
      zoom: 2,
      width: rect.width,
      height: rect.height,
    });
  });
  private pointerPos: Point = [0, 0];

  private onContainerPointerMove = (e: PointerEvent): void => {
    if (!this.peekArmed || this.lassoDrag) return;
    this.pointerPos = this.localPoint(e);
    this.peekFrame.schedule();
  };

  private onContainerPointerDown = (e: PointerEvent): void => {
    if (e.button !== 0 || !(this.lassoArmed || e.shiftKey)) return;
    this.lassoDrag = true;
    this.peek = null;
    this.lassoPath = [this.localPoint(e)];
    (e.currentTarget as HTMLElement)?.setPointerCapture?.(e.pointerId);
    e.preventDefault();
    e.stopPropagation();
  };

  private onContainerPointerMoveCapture = (e: PointerEvent): void => {
    if (!this.lassoDrag) return;
    const p = this.localPoint(e);
    const last = this.lassoPath.at(-1);
    if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) >= 4) {
      this.lassoPath = [...this.lassoPath.slice(-199), p];
    }
    e.preventDefault();
    e.stopPropagation();
  };

  private onContainerPointerUpCapture = (e: PointerEvent): void => {
    if (!this.lassoDrag) return;
    this.lassoDrag = false;
    const ids = lassoSelect(this.screenNodes(), this.lassoPath);
    this.lassoPath = [];
    (e.currentTarget as HTMLElement)?.releasePointerCapture?.(e.pointerId);
    eventBus.emit('graph:lasso', { ids });
    $selectedNodeId.set(ids[0] ?? null);
    setWorkspaceSelection(ids);
    e.preventDefault();
    e.stopPropagation();
  };

  private zoomIn = () => this.zoomBy(1 / 1.3);

  private zoomOut = () => this.zoomBy(1.3);

  private zoomBy = (factor: number) => {
    const controls = this.sg?.cameraControls;
    if (!controls?.spherical) return;
    controls.spherical.radius = Math.max(50, controls.spherical.radius * factor);
    controls.update?.();
  };

  /**
   * Visualize a derivation DAG in the 3D graph.
   * Creates nodes for premises and conclusions, edges for inference rules,
   * and animates the camera flying through the proof path.
   */
  private traceDerivation = async (payload: TracePayload): Promise<void> => {
    // The test-api namespace registers at connect, before SpaceGraph
    // finishes initializing in firstUpdated — a trace arriving in that
    // window waits for the viewport instead of dropping (golden-lane
    // race; same readiness poll as the graph3d renderer's ensureViewport).
    if (!this.sg) {
      await new Promise<void>((resolve) => {
        const check = (): void => (this.sg ? resolve() : void setTimeout(check, 50));
        check();
      });
    }

    // The trace owns the camera for its fly-through; auto-framing stays out.
    this.userOrbited = true;
    const graph = buildTraceGraph(payload, this.traceGeneration++);

    // Fade and push back earlier traces so two proofs compare side by side.
    this.traceOverlays = this.traceOverlays.map((overlay, index) =>
      this.updateTraceOverlay(dimTraceGraph(overlay, index + 1))
    );
    while (this.traceOverlays.length >= MAX_TRACE_OVERLAYS) {
      this.removeTraceOverlay(this.traceOverlays.shift()!);
    }

    this.traceOverlays.push(graph);
    this.applyTraceOverlay(graph);
    await this.animateTracePath(graph);
  };
  private updateTraceOverlay = (graph: TraceGraph): TraceGraph => {
    if (!this.sg) return graph;
    for (const node of graph.nodes) {
      this.sg.update({ nodes: [{ id: node.id, position: node.position, data: node.data }] });
    }
    for (const edge of graph.edges) {
      this.sg.update({ edges: [{ id: edge.id, data: edge.data }] });
    }
    return graph;
  };
  private applyTraceOverlay = (graph: TraceGraph): void => {
    if (!this.sg) return;
    for (const node of graph.nodes) {
      if (!this.sg.getNode(node.id)) this.sg.addNode(node);
    }
    for (const edge of graph.edges) {
      if (!this.sg.getEdge(edge.id)) this.sg.addEdge(edge);
    }
  };
  private removeTraceOverlay = (graph: TraceGraph): void => {
    if (!this.sg) return;
    for (const edge of graph.edges) this.sg.removeEdge(edge.id);
    for (const node of graph.nodes) this.sg.removeNode(node.id);
  };
  private reapplyTraceOverlays = (): void => {
    for (const overlay of this.traceOverlays) {
      this.applyTraceOverlay(overlay);
      this.updateTraceOverlay(overlay);
    }
  };
  private animateTracePath = async (graph: TraceGraph): Promise<void> => {
    if (!this.sg) return;
    const positions = new Map(graph.nodes.map((node) => [node.id, node.position]));
    // Let the renderer commit the new nodes before the camera starts moving.
    await new Promise((resolve) => setTimeout(resolve, 50));
    for (const nodeId of graph.path) {
      const position = positions.get(nodeId);
      if (!position || !this.sg) continue;
      const [x, y, z] = position;
      this.sg.setCamera([x, y + 300, z + 300], [x, y, z]);
      await new Promise((resolve) => setTimeout(resolve, 800));
    }
    this.sg.fitView(undefined, 0.5);
  };
  private searchGraph = (query: string) => {
    if (!this.sg || !query.trim()) return;
    const needle = query.toLowerCase();
    const match = [...this.sg.graph.nodes.values()].find((n) => {
      const d: Record<string, unknown> = n.data ?? {};
      return String(d.term ?? d.label ?? n.id)
        .toLowerCase()
        .includes(needle);
    });
    if (match) this.sg.focusNode(match.id, 100, 0.4);
  };

  private setupNodeInteractions(node: any): void {
    const object = node.object;
    if (!object) return;

    // Raycast on click
    object.userData = { ...object.userData, nodeId: node.id };

    // Label legibility (Batch 21): SG sprites bake term text at 26px on a
    // 256px canvas and scale it by node size — illegible at focus zoom.
    // Scale the sprite up host-side (text texture unchanged, just larger).
    for (const child of object.children ?? []) {
      if (child.isSprite && child.scale) {
        child.scale.set(child.scale.x * 1.7, child.scale.y * 1.7, 1);
      }
    }
  }

  private handleNodeUpdate(node: any, changes: any): void {
    // Visual updates handled by modulation pipeline — no-op
  }

  private handleNodeRemove(nodeId: string): void {
    // Clean up
  }

  private focusEdges(): { source: string; target: string }[] {
    return [
      ...[...$graphEdges.get().keys()].flatMap((key) => {
        const [source, target] = key.split('->');
        return source && target ? [{ source, target }] : [];
      }),
      ...projectWorkspaceGraph($workspaceGraph.get()).edges.values(),
    ];
  }

  private applyTheme = (): void => {
    const sg = this.sg;
    if (!sg) return;
    for (const node of sg.graph.nodes.values()) {
      if (node.data?.workspace && node.domElement) {
        Object.assign(node.domElement.style, workspaceCardStyle(String(node.data.kind ?? 'raw')));
      }
    }
    clearNodeStyles(sg);
    applyDelta(
      {
        getNode: sg.getNode.bind(sg),
        getEdge: sg.getEdge.bind(sg),
        updatePosition: (id, pos) => this.updatePosition(id, pos),
      },
      evaluateLens()
    );
    const focusId = focusRefId($focus.get()) ?? null;
    applyFocusOverlay(
      sg,
      focusId,
      focusId ? focusNeighborhood(focusId, this.focusEdges()) : new Set()
    );
    this.applyGraphFilter();
    sg.render();
  };

  private applyGraphFilter(): void {
    if (!this.sg) return;
    const filter = $graphFilter.get();
    const capFilter = $capabilityFilter.get();
    for (const node of this.sg.graph.nodes.values()) {
      if (filter === 'contradiction') {
        node.object.visible = !!node.data?.isContradiction;
      } else if (capFilter !== 'all') {
        const caps: string[] = node.data?.capabilities ?? [];
        node.object.visible = caps.includes(capFilter);
      } else {
        node.object.visible = true;
      }
    }
  }

  private restoreViewport(vp: { x: number; y: number; zoom: number }) {
    this.viewportSync?.restoreViewport(vp);
  }

  private restoreLensViewport(): void {
    this.viewportSync?.restoreLensViewport();
  }

  private centerOnNode(id: string | null): void {
    if (!id || !this.sg) return;
    this.userOrbited = true;
    this.sg.focusNode(id, 100, 1);
  }

  private syncGraph(): void {
    this.syncFrame.schedule();
  }

  private applyGraphSync(): void {
    if (!this.sg) return;
    const nodes = $graphNodes.get();
    const edges = $graphEdges.get();
    const graphFilter = $graphFilter.get();
    const wsProjection = projectWorkspaceGraph($workspaceGraph.get());
    const wsNodeIds = new Set(wsProjection.nodes.keys());
    const wsEdgeIds = new Set(wsProjection.edges.keys());

    // Diff and apply
    const currentNodeIds = new Set<string>(
      this.sg.graph.nodes.keys() as unknown as Iterable<string>
    );
    const targetNodeIds = new Set(nodes.keys());

    // Remove nodes no longer present — derivation traces are overlays, not store data.
    for (const id of currentNodeIds) {
      if (id.startsWith('trace:') || wsNodeIds.has(id)) continue;
      if (!targetNodeIds.has(id)) {
        this.sg.removeNode(id);
      }
    }

    // Add or update nodes
    const glyphType = glyphNodeType(nodes.size);
    for (const [nodeId, nd] of nodes) {
      const kind = nodeKind(nd as unknown as Record<string, unknown>);
      if (this.sg.getNode(nodeId)) {
        // Update existing
        this.sg.update({
          nodes: [{ id: nodeId, data: { ...nd, kind } }],
        });
      } else {
        // Add new
        const nodeType = glyphType;
        const position: [number, number, number] = nd.layout
          ? [nd.layout.x ?? 0, nd.layout.y ?? 0, 0]
          : [0, 0, 0];

        const nodeData: Record<string, unknown> = {
          color: theme.colors.textSecondary,
          priority: nd.priority,
          confidence: nd.confidence,
          isContradiction: nd.isContradiction,
          label: nd.label,
          html: nd.html,
          kind,
          shape: 'sphere',
          geometryFamily: 'sphere',
          // Larger glyphs (Batch 21): the label sprite scales with node size,
          // so 56 keeps term labels readable at focus zoom.
          size: 56,
        };

        this.sg.addNode({
          id: nodeId,
          type: nodeType,
          label: nd.label ?? nodeId,
          position,
          data: nodeData,
        });
      }
    }

    // Sync edges
    const currentEdgeKeys = new Set<string>(
      Array.from(this.sg.graph.edges.keys()) as unknown as string[]
    );
    const targetEdgeKeys = new Set(edges.keys());

    for (const key of currentEdgeKeys) {
      if (key.startsWith('trace:') || wsEdgeIds.has(key)) continue;
      if (!targetEdgeKeys.has(key)) {
        // Need to find edge by source/target
        const [source, target] = key.split('->');
        this.sg.removeEdge(key);
      }
    }

    const edgeEntries = [...edges].flatMap(([key, ed]) => {
      const [source, target] = key.split('->');
      return source && target
        ? [
            {
              id: key,
              source,
              target,
              type: ed.type as string | undefined,
              data: (ed.data ?? {}) as Record<string, unknown>,
            },
          ]
        : [];
    });
    const pairCounts = edgePairCounts(edgeEntries);
    for (const edge of edgeEntries) {
      if (currentEdgeKeys.has(edge.id)) continue;
      const spec = edgeRenderSpec(edge, pairCounts.get(edgePairKey(edge.source, edge.target)) ?? 1);
      this.sg.addEdge({
        id: edge.id,
        source: edge.source,
        target: edge.target,
        type: spec.type,
        data: grayEdgeData({ ...edge.data, ...spec.data }),
      });
    }

    // Workspace layer (N3): projection blocks as pinned 192×64 cards on the
    // shared grid, left of the glyph cloud; size-aware force layout repels
    // glyphs off them instead of spring-overlapping rects (the Cytoscape cose class).
    for (const [id, node] of [...this.sg.graph.nodes]) {
      if (node.data?.workspace === true && !wsNodeIds.has(id)) this.sg.removeNode(id);
    }
    for (const [id, edge] of [...this.sg.graph.edges]) {
      if (edge.data?.workspace === true && !wsEdgeIds.has(id)) this.sg.removeEdge(id);
    }
    const gridAnchor = workspaceGridAnchor(wsNodeIds.size);
    const gridPositions = workspaceGridPositions($workspaceGraph.get(), gridAnchor);
    for (const [id, nd] of wsProjection.nodes) {
      const p = gridPositions.get(id);
      const pos: [number, number, number] = p ? [p.x, p.y, 0] : [0, 0, 0];
      if (this.sg.getNode(id)) this.updatePosition(id, pos);
      else this.sg.addNode(workspaceNodeSpec(nd, pos));
    }
    for (const [id, ed] of wsProjection.edges) {
      if (!this.sg.graph.edges.has(id)) {
        this.sg.addEdge({
          id,
          source: ed.source,
          target: ed.target,
          type: 'CurvedEdge',
          data: grayEdgeData({ label: ed.label, workspace: true }),
        });
      }
    }

    // Apply modulation pipeline after sync
    clearNodeStyles(this.sg);
    const delta = evaluateLens();
    const isEdgeCheck = (id: string) => $graphEdges.get().has(id);
    const unsupported = checkUnsupportedChannels(delta, isEdgeCheck);
    this.showUnsupportedWarning(unsupported);
    applyDelta(
      {
        getNode: this.sg.getNode.bind(this.sg),
        getEdge: this.sg.getEdge.bind(this.sg),
        updatePosition: (id, pos) => this.updatePosition(id, pos),
      },
      delta
    );
    const focusId = focusRefId($focus.get()) ?? null;
    applyFocusOverlay(
      this.sg,
      focusId,
      focusId ? focusNeighborhood(focusId, this.focusEdges()) : new Set()
    );
    this.applyGraphFilter();

    // Run layout if needed
    const currentNodeCount = this.sg.nodeCount;
    const isFirstLayout = currentNodeCount <= 1;
    if (isFirstLayout || layoutRegistry.shouldRelayout(this.prevNodeCount, currentNodeCount)) {
      layoutRegistry.runSurface(this.sg, layoutRegistry.getForScope($layoutScope.get()), {
        animate: isFirstLayout,
        duration: isFirstLayout ? 0 : 1.0,
      });
    }
    // Layout moves every node; restore the trace overlay positions afterwards.
    this.reapplyTraceOverlays();
    this.prevNodeCount = currentNodeCount;

    // First-paint framing (G1): while the camera is unowned, every sync
    // reframes the whole graph (cards + glyphs, extents included in
    // fitView's bounds). Gating on relayout misses streamed growth — the
    // relayout heuristic compares consecutive syncs, and the workspace grid
    // keeps expanding left as blocks arrive, clipping past a one-shot fit.
    if (!this.userOrbited && currentNodeCount > 0) {
      this.sg.fitView(undefined, 0, undefined, { insets: FIT_INSETS });
    }

    // Update multi-select styles
    const selectedIds = $selectedNodeIds.get();
    this.sg.selection.clear();
    for (const id of selectedIds) {
      this.sg.select(id);
    }
    this.syncAccessibility();
    this.syncTelemetry();
    this.minimapFrame.schedule();
  }

  private syncAccessibility(): void {
    if (!this.a11y || !this.sg) return;
    const items: AccessibleItem[] = [...this.sg.graph.nodes.values()].map((node) => ({
      id: node.id,
      label: String(node.data?.label ?? node.label ?? node.id),
      kind: String(node.data?.kind ?? node.type ?? ''),
      status: node.data?.isContradiction ? 'contradiction' : undefined,
    }));
    const edges: AccessibleEdge[] = [...this.sg.graph.edges.values()].map((edge) => ({
      id: edge.id,
      source: String(edge.source?.id ?? ''),
      target: String(edge.target?.id ?? ''),
      label: `${String(edge.source?.id ?? '?')} to ${String(edge.target?.id ?? '?')}`,
    }));
    this.a11y.setItems(items);
    this.a11y.setEdges(edges);
    this.a11y.setSelected([...$selectedNodeIds.get()]);
  }

  private updatePosition(id: string, position: [number, number, number]): void {
    const node = this.sg?.getNode(id);
    if (node?.object) {
      this.sg?.update({ nodes: [{ id, position }] });
    }
  }
}

// Track the active SpaceGraphViewport instance for external access (e.g., graph3d renderer)
let activeSpaceGraphViewport: SpaceGraphViewport | null = null;

export function getSpaceGraphViewport(): SpaceGraphViewport | null {
  return activeSpaceGraphViewport;
}

// Set active instance in connectedCallback and clear in disconnectedCallback
// We need to modify the class to update this global
