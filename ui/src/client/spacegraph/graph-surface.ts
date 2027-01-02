import { css, html, type TemplateResult } from 'lit';
import { property, state } from 'lit/decorators.js';
import { edgeKey } from '../../shared/index';
import {
  $activeLens,
  $capabilityFilter,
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
  $lensLayout,
  $lensViewport,
  $selectedEdgeId,
  $selectedNodeId,
  $selectedNodeIds,
  $viewport,
  $workspaceGraph,
  attendFocus,
  BaseComponent,
  coalesce,
  eventBus,
  linkRefFor,
  mountTestApi,
  narsBackend,
  projectWorkspaceGraph,
  resolveBlockRef,
  revealBlock,
  send,
  setActiveLayout,
  setWorkspaceFocus,
  setWorkspaceSelection,
  toggleCollapsed,
} from '../core/index';
import { getViewScope, type ViewScope, type ViewportState } from '../core/view-scope';
import {
  createActivationController,
  type ActivationController,
} from '../core/activation';
import type {
  GraphViewDimension,
  GraphViewEvent,
  GraphViewSpec,
} from '../core/graph-view-spec';
import { applyWorkspaceOps as applyOps, type WorkspaceOp } from '../core/workspace-graph';
import type { Delta } from '../modulation/types';
import { focus, focusKey, focusRefId, MIND_FOCUS } from '../framework/coordinates';
import { $focusStack } from '../kernel/state';
import { layoutRegistry } from '../utils/layout-registry';
import { createViewportSync, persistViewport } from '../utils/viewport-utils';
import { lassoPathData, lassoSelect, peekLens, type Point, type PeekLens } from './graph-peek';
import { SpaceGraphViewAdapter } from './graph-view-adapter';
import { buildGraphViewSpec } from './graph-view-model';
import { telemetryOverlay } from './adapter-3d';
import { $agentBudget, $agentRuns } from '../core/store';
import { $cognitiveMetrics } from '../core/index';
import { $telemetry } from '../core/store';
import './../components/graph-minimap';
import './../components/graph-popover';
import './../components/graph-legend';
import './../components/ambient-layer';

/** Shared implementation for the 2D and 3D graph surfaces. */
export abstract class GraphSurfaceViewport extends BaseComponent {
  static override styles = css`
    :host {
      display: block;
      position: relative;
      flex: 1;
      min-height: 0;
      background: var(--colors-semantic-bg-base);
    }
    #sg-container {
      width: 100%;
      height: 100%;
      position: relative;
      touch-action: none;
      user-select: none;
      background-image: radial-gradient(
        ellipse 90% 70% at 50% 42%,
        rgba(255, 255, 255, 0.04),
        transparent 65%
      );
    }
    #sg-container:focus-visible {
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
      z-index: 3;
    }
    .context-menu {
      position: absolute;
      background: var(--colors-semantic-bg-panel-solid);
      border: 1px solid var(--colors-semantic-border-default);
      border-radius: var(--borderRadius-component-panel);
      padding: var(--spacing-scale-1);
      font-family: var(--typography-fontFamilies-data);
      font-size: var(--typography-scale-xs);
      z-index: var(--zIndex-layers-panel);
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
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
    @media (max-width: 520px) {
      .context-menu { max-width: calc(100vw - 16px); }
      .context-item { min-height: 36px; }
      .warning { max-width: calc(100vw - 16px); }
    }
    .context-divider {
      height: 1px;
      background: var(--colors-semantic-border-subtle);
      margin: var(--spacing-scale-1) 0;
    }
    .peek-lens {
      position: absolute;
      border-radius: 50%;
      pointer-events: none;
      overflow: hidden;
      z-index: 6;
      border: 1px solid var(--colors-semantic-accent-primary);
      background: var(--colors-semantic-bg-panel-solid);
      box-shadow: 0 6px 20px rgba(0, 0, 0, 0.45);
      transform: translate(-50%, -50%);
    }
    .peek-item {
      position: absolute;
      padding: 2px 4px;
      border-radius: 3px;
      overflow: hidden;
      white-space: nowrap;
      font-family: var(--typography-fontFamilies-data);
      font-size: 10px;
      background: var(--colors-semantic-bg-panel-solid);
      border: 1px solid var(--colors-semantic-border-default);
      color: var(--colors-semantic-text-primary);
    }
    .peek-item[data-contradiction='true'] {
      border-color: var(--colors-primitive-warning);
    }
    .lasso {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      pointer-events: none;
      z-index: 6;
    }
    .lasso path {
      fill: var(--colors-semantic-accent-primary-subtle);
      stroke: var(--colors-semantic-accent-primary);
      stroke-width: 1.5;
      stroke-dasharray: 4 3;
    }
  `;

  @property({ type: Number }) embedDepth = 0;
  @property({ type: String, attribute: 'view-id' }) viewId?: string;

  protected abstract readonly dimension: GraphViewDimension;
  protected abstract readonly apiNamespace: 'graph' | 'spacegraph';

  protected adapter: SpaceGraphViewAdapter | null = null;
  protected activation: ActivationController = createActivationController();
  private hostActive = true;
  private hostVisible = true;
  private localVisible = true;
  private documentVisible = true;
  protected mounted = { current: false };
  protected viewportSync: ReturnType<typeof createViewportSync> | null = null;
  protected currentSpec: GraphViewSpec | null = null;
  protected userInteracted = false;
  protected prevNodeCount = 0;
  protected telemetry = false;
  private scope?: ViewScope;
  private cleanup: (() => void)[] = [];
  private focusedRef?: string;
  private popoverTimer: ReturnType<typeof setTimeout> | null = null;
  private contextTarget: string | null = null;
  private pointerPos: Point = [0, 0];
  private peekArmed = false;
  private lassoArmed = false;
  private lassoDrag = false;
  private telemetryNodes = new Set<string>();
  private readonly peekFrame = coalesce(() => this.updatePeek());
  private readonly minimapFrame = coalesce(() => this.emitMinimapSnapshot());

  @state() protected contextMenu: {
    x: number;
    y: number;
    nodeId: string;
    blockRef?: string;
  } | null = null;
  @state() protected nodePopover: { x: number; y: number; ref?: string; link?: string } | null =
    null;
  @state() protected legendOpen = false;
  @state() protected peek: PeekLens | null = null;
  @state() protected lassoPath: Point[] = [];
  @state() protected unsupportedChannelsWarning: string | null = null;

  protected readonly syncFrame = coalesce(() => this.applySync());

  override connectedCallback(): void {
    super.connectedCallback();
    this.adapter = new SpaceGraphViewAdapter(this.dimension);
    this.activation = createActivationController();
    this.activation.register({
      suspend: () => {
        this.syncFrame.cancel();
        this.minimapFrame.cancel();
        this.peekFrame.cancel();
        this.adapter?.suspend();
      },
      resume: () => {
        this.adapter?.resume();
        this.syncFrame.schedule();
        this.minimapFrame.schedule();
      },
    });
    this.viewportSync = createViewportSync(() => this.adapter?.instance ?? null, this.mounted, true);

    // Resolve scoped viewport state when viewId is set (multiple independent graph views).
    if (this.viewId) {
      this.scope = getViewScope(this.viewId);
    }

    // Watch scoped atoms when viewId is set, else global atoms.
    const watchSources: Array<{ subscribe(fn: () => void): () => void; get(): unknown }> = [
      $graphNodes,
      $graphEdges,
      $workspaceGraph,
      $collapsedBlocks,
      $graphMeta,
    ];
    if (this.scope) {
      watchSources.push(
        this.scope.filter,
        this.scope.capabilityFilter,
        this.scope.layer,
        this.scope.selectedNodeIds,
        this.scope.selectedNodeId,
        this.scope.selectedEdgeId,
        this.scope.focus,
        this.scope.lens,
      );
    } else {
      watchSources.push(
        $graphFilter,
        $capabilityFilter,
        $graphLayer,
        $selectedNodeIds,
        $selectedNodeId,
        $selectedEdgeId,
        $focus,
        $activeLens,
      );
    }
    for (const source of watchSources) {
      this.watchWith(source as any, () => this.syncFrame.schedule());
    }
    // Scoped layout selection (pane toolbar) must actually re-lay out the
    // view, not just update the select's value.
    if (this.scope) {
      const scopeLayout = this.scope.layout;
      this.watchWith(scopeLayout, (layoutName) => {
        if (!this.mounted.current || !this.adapter) return;
        this.runLayoutAndFit(layoutName, { animate: false });
        this.syncFrame.schedule();
      });
    }
    this.watchWith($graphFit, (policy) => {
      if (this.mounted.current) this.adapter?.fit(policy ?? 'legible');
    });
    // Watch scoped viewport when viewId is set, else global $viewport.
    if (this.scope) {
      const scopeViewport = this.scope.viewport;
      this.watchWith(scopeViewport, (vp: ViewportState) => {
        if (!this.mounted.current) this.viewportSync?.restoreViewport(vp);
      });
    } else {
      this.watchWith($viewport, (vp) => {
        if (!this.mounted.current) this.viewportSync?.restoreViewport(vp);
      });
    }

    eventBus.on('graph:layout', this.layoutHandler);
    if (!this.scope) {
      eventBus.on('graph:zoom-in', this.zoomIn);
      eventBus.on('graph:zoom-out', this.zoomOut);
      eventBus.on('graph:fit', this.fitGraph);
    }
    eventBus.on('graph:search', this.searchGraph);
    eventBus.on('graph:pan-to', this.panTo);
    eventBus.on('graph:legend-toggle', this.toggleLegend);
    eventBus.on('graph:peek-toggle', this.togglePeek);
    eventBus.on('graph:lasso-toggle', this.toggleLasso);
    eventBus.on('graph:telemetry-toggle', this.toggleTelemetry);
    eventBus.on('theme:change', this.onThemeChange);
    this.cleanup.push(
      () => eventBus.off('graph:layout', this.layoutHandler),
      () => eventBus.off('graph:search', this.searchGraph),
      () => eventBus.off('graph:pan-to', this.panTo),
      () => eventBus.off('graph:legend-toggle', this.toggleLegend),
      () => eventBus.off('graph:peek-toggle', this.togglePeek),
      () => eventBus.off('graph:lasso-toggle', this.toggleLasso),
      () => eventBus.off('graph:telemetry-toggle', this.toggleTelemetry),
      () => eventBus.off('theme:change', this.onThemeChange)
    );
    if (!this.scope) {
      this.cleanup.push(
        () => eventBus.off('graph:zoom-in', this.zoomIn),
        () => eventBus.off('graph:zoom-out', this.zoomOut),
        () => eventBus.off('graph:fit', this.fitGraph)
      );
    }

    this.mountApi();
    this.onRegistered();
  }

  override disconnectedCallback(): void {
    this.syncFrame.cancel();
    this.minimapFrame.cancel();
    this.peekFrame.cancel();
    if (this.popoverTimer) clearTimeout(this.popoverTimer);
    this.onUnregistered();
    for (const dispose of this.cleanup.splice(0)) dispose();
    this.activation.dispose();
    this.adapter?.dispose();
    this.adapter = null;
    this.telemetryNodes.clear();
    super.disconnectedCallback();
  }

  protected onRegistered(): void {}
  protected onUnregistered(): void {}

  protected override async firstUpdated(): Promise<void> {
    const host = this.shadowRoot?.getElementById('sg-container') as HTMLElement | null;
    if (!host || !this.adapter) return;
    await this.adapter.mount(host);
    if (!this.isConnected || !this.adapter) {
      this.adapter?.dispose();
      return;
    }
    const sg = this.adapter.instance;
    if (sg) {
      this.cleanup.push(
        sg.watch('camera:change', this.onCameraChange),
        sg.watch('preRender', () => undefined)
      );
    }
    this.cleanup.push(
      this.adapter.subscribe((event) => this.onGraphEvent(event))
    );
    const ownCamera = (): void => {
      this.userInteracted = true;
    };
    host.addEventListener('pointerdown', ownCamera, { passive: true });
    host.addEventListener('wheel', ownCamera, { passive: true });
    host.addEventListener('pointerdown', this.onContainerPointerDown, true);
    host.addEventListener('pointermove', this.onContainerPointerMoveCapture, true);
    host.addEventListener('pointerup', this.onContainerPointerUpCapture, true);
    host.addEventListener('pointermove', this.onContainerPointerMove, { passive: true });
    this.cleanup.push(
      () => host.removeEventListener('pointerdown', ownCamera),
      () => host.removeEventListener('wheel', ownCamera),
      () => host.removeEventListener('pointerdown', this.onContainerPointerDown, true),
      () => host.removeEventListener('pointermove', this.onContainerPointerMoveCapture, true),
      () => host.removeEventListener('pointerup', this.onContainerPointerUpCapture, true),
      () => host.removeEventListener('pointermove', this.onContainerPointerMove)
    );
    if (typeof IntersectionObserver === 'function') {
      const observer = new IntersectionObserver((entries) => {
        const entry = entries.at(-1);
        if (entry) this.setVisible(entry.isIntersecting);
      });
      observer.observe(host);
      this.cleanup.push(() => observer.disconnect());
    }
    const onVisibility = (): void => {
      this.documentVisible = document.visibilityState !== 'hidden';
      this.applyActivationVisibility();
    };
    document.addEventListener('visibilitychange', onVisibility);
    this.cleanup.push(() => document.removeEventListener('visibilitychange', onVisibility));
    if (this.mounted.current) {
      this.viewportSync?.restoreViewport(this.scope?.viewport.get() ?? $viewport.get());
    }
    this.syncFrame.schedule();
    this.onReady();
  }

  protected onReady(): void {}

  protected setActive(active: boolean): void {
    this.hostActive = active;
    this.applyActivationVisibility();
  }

  protected setVisible(visible: boolean): void {
    this.localVisible = visible;
    this.applyActivationVisibility();
  }

  /** Host-driven visibility (dock tab/group/collapse/pop-out state). */
  setSurfaceActivity(active: boolean, visible: boolean): void {
    this.hostActive = active;
    this.hostVisible = visible;
    this.applyActivationVisibility();
  }

  private applyActivationVisibility(): void {
    this.activation.setActive(this.hostActive);
    this.activation.setVisible(
      this.hostVisible && this.localVisible && this.documentVisible
    );
  }

  get sg(): SpaceGraphViewAdapter['instance'] {
    return this.adapter?.instance ?? null;
  }

  protected get spec(): GraphViewSpec | null {
    return this.currentSpec;
  }

  protected extraTestApi(): Record<string, unknown> {
    return {};
  }

  private mountApi(): void {
    mountTestApi(this.apiNamespace, {
      getNodeCount: () => this.sg?.nodeCount ?? 0,
      getEdgeCount: () => this.sg?.edgeCount ?? 0,
      getNodeData: (id: string) => this.sg?.getNode(id)?.data ?? null,
      getNodePosition: (id: string) => {
        const node = this.sg?.getNode(id) as unknown as
          | { position?: unknown; object?: { position?: unknown } }
          | undefined;
        return node?.object?.position ?? node?.position ?? null;
      },
      getEdgeData: (source: string, target: string) =>
        $graphEdges.get().get(`${source}->${target}`) ?? null,
      getAllNodeIds: () => {
        const engineIds = new Set($graphNodes.get().keys());
        const all = [...(this.sg?.graph.nodes.values() ?? [])].map((node: any) => String(node?.id ?? ''));
        return [...all.filter((id) => engineIds.has(id)), ...all.filter((id) => !engineIds.has(id))];
      },
      getAllEdgeIds: () => {
        const engineIds = new Set($graphEdges.get().keys());
        const all = [...(this.sg?.graph.edges.values() ?? [])].map((edge: any) => String(edge?.id ?? ''));
        return [...all.filter((id) => engineIds.has(id)), ...all.filter((id) => !engineIds.has(id))];
      },
      getAllEdges: () => {
        const engineIds = new Set($graphEdges.get().keys());
        const all = [...(this.sg?.graph.edges.values() ?? [])].map((edge: any) => ({
          id: String(edge?.id ?? ''),
          source: String(edge?.source?.id ?? edge?.source ?? ''),
          target: String(edge?.target?.id ?? edge?.target ?? ''),
        }));
        return [...all.filter((edge) => engineIds.has(edge.id)), ...all.filter((edge) => !engineIds.has(edge.id))];
      },
      clickNode: (id: string) => this.selectNode(id, false),
      selectBlock: (id: string) => setWorkspaceSelection([id]),
      clickEdge: (source: string, target: string) =>
        this.selectEdge(`${source}->${target}`, source, target),
      focusNode: (id: string) => this.adapter?.focus(id),
      setGraphData: (nodes: Map<string, any>, edges: Map<string, any>) => {
        $graphNodes.set(nodes);
        $graphEdges.set(edges);
      },
      setLayout: (name: string, opts: { fit?: boolean } = {}) => {
        if (this.scope) this.scope.layout.set(name);
        else setActiveLayout(name);
        this.runLayoutAndFit(name, { fit: opts.fit ?? true, animate: false }, opts.fit ?? true);
      },
      getViewport: () => {
        const vp = this.adapter?.getViewport() ?? { x: 0, y: 0, zoom: 1 };
        return { zoom: vp.zoom, pan: { x: vp.x, y: vp.y }, x: vp.x, y: vp.y };
      },
      getHtmlBodyBudget: () => {
        const labels = this.spec?.nodes.filter((n) => n.workspace && n.visible !== false) ?? [];
        return { mounted: labels.length, hidden: 0 };
      },
      setZoom: (level: number) => {
        this.sg?.setZoom(level);
        if (this.scope) {
          const cur = this.scope.viewport.get();
          this.scope.viewport.set({ ...cur, zoom: level });
        } else {
          const cur = $viewport.get();
          $viewport.set({ ...cur, zoom: level });
        }
      },
      getRenderedNodeSizes: () =>
        [...(this.sg?.graph.nodes.values() ?? [])]
          .filter((node: any) => node?.data?.workspace !== true)
          .map((node: any) => ({ id: String(node.id), size: 56 })),
      ...this.extraTestApi(),
    });
  }

  protected override render(): TemplateResult {
    const meta = $graphMeta.get();
    return html`
      <s-ambient-layer></s-ambient-layer>
      <div id="sg-container" tabindex="0"></div>
      ${
        meta?.truncated
          ? html`<div class="warning">▼ ${meta.totalHidden} lower-priority concepts hidden</div>`
          : ''
      }
      ${
        this.unsupportedChannelsWarning
          ? html`<div class="warning">${this.unsupportedChannelsWarning}</div>`
          : ''
      }
      ${
        this.peek
          ? html`<div
              class="peek-lens"
              style="left:${this.peek.x}px;top:${this.peek.y}px;width:${this.peek.radius * 2}px;height:${this.peek.radius * 2}px"
              role="img"
              aria-label="Hover magnifier"
            >
              ${this.peek.items.map(
                (n) =>
                  html`<div
                    class="peek-item"
                    data-contradiction=${String(Boolean(n.contradiction))}
                    style="left:${n.px - (this.peek!.x - this.peek!.radius)}px;top:${n.py - (this.peek!.y - this.peek!.radius)}px;width:${n.pw}px;height:${n.ph}px"
                  >
                    ${n.label}
                  </div>`
              )}
            </div>`
          : ''
      }
      ${
        this.lassoPath.length > 1
          ? html`<svg class="lasso" aria-hidden="true"><path d=${lassoPathData(this.lassoPath)} /></svg>`
          : ''
      }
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
          ? html`<div
              class="context-menu"
              style="left:${this.contextMenu.x}px;top:${this.contextMenu.y}px"
            >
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
            </div>`
          : ''
      }
      <graph-minimap .viewId=${this.viewId}></graph-minimap>
      ${this.legendOpen ? html`<graph-legend .viewId=${this.viewId}></graph-legend>` : ''}
    `;
  }

  private onGraphEvent(event: GraphViewEvent): void {
    switch (event.type) {
      case 'node-click':
        this.selectNode(event.id, event.shiftKey === true);
        break;
      case 'edge-click':
        this.selectEdge(event.id, event.source, event.target);
        break;
      case 'background-click':
        this.clearSelection();
        break;
      case 'node-dblclick':
        this.onNodeDoubleClick(event.id);
        break;
      case 'edge-dblclick':
        this.setFocus(event.target ?? event.source);
        break;
      case 'node-contextmenu':
        this.openNodeContextMenu(event.id, event.x, event.y);
        break;
      case 'edge-contextmenu':
        break;
      case 'node-hover':
        if (event.entered) this.showNodePopover(event.id, event.x ?? 0, event.y ?? 0);
        else this.clearPopover();
        break;
      case 'edge-hover':
        if (event.entered) this.showEdgePopover(event.source, event.target, event.x ?? 0, event.y ?? 0);
        else this.clearPopover();
        break;
    }
  }

  private nodeById(id: string) {
    return this.spec?.nodes.find((node) => node.id === id);
  }

  private selectNode(id: string, shiftKey: boolean): void {
    const node = this.nodeById(id);
    if (shiftKey) {
      this.toggleMultiSelect(id);
      return;
    }
    if (this.scope) {
      this.scope.selectedNodeId.set(id);
      this.scope.selectedNodeIds.set(new Set([id]));
      this.scope.focus.set(focus.concept(id));
      setWorkspaceSelection([id]);
      setWorkspaceFocus(id);
    } else {
      $selectedNodeId.set(id);
      setWorkspaceSelection([id]);
      setWorkspaceFocus(id);
    }
    if (!$workspaceGraph.get().blocks.has(id)) {
      $focusStack.set(focus.concept(id));
    }
    if (!node?.workspace && !$workspaceGraph.get().blocks.has(id)) {
      const term = node?.term ?? node?.label ?? id;
      $focusTerm.set(term);
      send({ type: 'focus.set', term });
    }
    eventBus.emit('overlay:open', { id: 'inspector', ref: id });
  }

  private selectEdge(key: string, source: string, target: string): void {
    if (this.scope) {
      this.scope.selectedEdgeId.set(`${source}->${target}`);
      this.scope.selectedNodeId.set(null);
    } else {
      $selectedEdgeId.set(`${source}->${target}`);
      $selectedNodeId.set(null);
      setWorkspaceSelection([]);
    }
    eventBus.emit('overlay:open', { id: 'inspector', ref: source });
    void key;
  }

  private clearSelection(): void {
    if (this.scope) {
      this.scope.selectedNodeId.set(null);
      this.scope.selectedEdgeId.set(null);
      this.scope.selectedNodeIds.set(new Set());
      this.scope.focus.set(null);
    } else {
      $selectedNodeId.set(null);
      $selectedEdgeId.set(null);
      setWorkspaceSelection([]);
    }
    eventBus.emit('overlay:close', { id: 'inspector' });
    this.closeContextMenu();
  }

  private onNodeDoubleClick(id: string): void {
    const node = this.nodeById(id);
    if (node?.workspace) {
      const children = $workspaceGraph.get().blocks.get(id)?.children;
      if (children && children.length > 0) {
        toggleCollapsed(id);
        return;
      }
      if (this.scope) {
        this.scope.focus.set(focus.concept(id));
      } else {
        setWorkspaceFocus(id);
      }
      eventBus.emit('overlay:open', { id: 'explain', ref: id });
      return;
    }
    const term = node?.term ?? node?.label ?? id;
    $focusTerm.set(term);
    send({ type: 'focus.set', term });
  }

  private setFocus(id: string): void {
    if (this.scope) {
      this.scope.focus.set(focus.concept(id));
    } else {
      setWorkspaceFocus(id);
    }
  }

  private openNodeContextMenu(id: string, x: number, y: number): void {
    const node = this.nodeById(id);
    if (node?.workspace) {
      if (this.scope) {
        this.scope.focus.set(focus.concept(id));
      } else {
        setWorkspaceFocus(id);
      }
      eventBus.emit('overlay:open', { id: 'block-menu', ref: id });
      return;
    }
    this.contextTarget = id;
    this.contextMenu = {
      x,
      y,
      nodeId: id,
      blockRef: resolveBlockRef($workspaceGraph.get(), narsBackend, id),
    };
  }

  private showNodePopover(id: string, x: number, y: number): void {
    const ref = resolveBlockRef($workspaceGraph.get(), narsBackend, id);
    if (!ref) return;
    if (this.popoverTimer) clearTimeout(this.popoverTimer);
    this.popoverTimer = setTimeout(() => {
      this.nodePopover = { x, y, ref };
    }, 500);
  }

  private showEdgePopover(source: string, target: string, x: number, y: number): void {
    const link = linkRefFor(narsBackend, edgeKey(source, target));
    if (!link) return;
    if (this.popoverTimer) clearTimeout(this.popoverTimer);
    this.popoverTimer = setTimeout(() => {
      this.nodePopover = { x, y, link };
    }, 500);
  }

  private clearPopover(): void {
    if (this.popoverTimer) clearTimeout(this.popoverTimer);
    this.popoverTimer = null;
    this.nodePopover = null;
  }

  private closeContextMenu(): void {
    this.contextMenu = null;
    this.contextTarget = null;
  }

  private contextFocus(): void {
    if (this.contextTarget) this.setFocus(this.contextTarget);
    this.closeContextMenu();
  }

  private contextOpenBlock(): void {
    const ref = this.contextMenu?.blockRef;
    this.closeContextMenu();
    if (ref) revealBlock(ref);
  }

  private contextPin(): void {
    if (this.contextTarget) {
      const ids = new Set($selectedNodeIds.get());
      ids.add(this.contextTarget);
      setWorkspaceSelection(ids);
    }
    this.closeContextMenu();
  }

  private contextHide(): void {
    if (this.contextTarget) {
      const nodes = new Map($graphNodes.get());
      nodes.delete(this.contextTarget);
      $graphNodes.set(nodes);
    }
    this.closeContextMenu();
  }

  private contextCopy(): void {
    if (this.contextTarget) {
      const term =
        $graphNodes.get().get(this.contextTarget)?.term ??
        this.nodeById(this.contextTarget)?.term ??
        this.contextTarget;
      void navigator.clipboard?.writeText(term).catch(() => {});
    }
    this.closeContextMenu();
  }

  private toggleMultiSelect(id: string): void {
    if (this.scope) {
      const selected = new Set(this.scope.selectedNodeIds.get());
      if (selected.has(id)) selected.delete(id);
      else selected.add(id);
      this.scope.selectedNodeIds.set(selected);
      if (selected.size === 1) this.scope.selectedNodeId.set([...selected][0] ?? null);
      else if (selected.size === 0) this.scope.selectedNodeId.set(null);
    } else {
      const selected = new Set($selectedNodeIds.get());
      if (selected.has(id)) selected.delete(id);
      else selected.add(id);
      setWorkspaceSelection(selected);
      if (selected.size === 1) $selectedNodeId.set([...selected][0] ?? null);
      else if (selected.size === 0) $selectedNodeId.set(null);
    }
  }

  /**
   * Run a layout and frame visible nodes once it settles. Async surfaces
   * resolve after their simulation; deterministic positions complete at once.
   */
  private runLayoutAndFit(
    layoutName: string,
    options: Record<string, unknown>,
    fit = true
  ): void {
    const adapter = this.adapter;
    if (!adapter) return;
    const applyFit = (): void => {
      if (fit && this.mounted.current && adapter === this.adapter) {
        adapter.fit($graphFit.get());
      }
    };
    const result = adapter.runLayout(layoutName, options);
    if (result && typeof (result as Promise<void>).then === 'function') {
      void Promise.resolve(result).then(applyFit, applyFit);
    } else {
      applyFit();
    }
  }

  private layoutHandler = (layoutName: string): void => {
    if (this.scope) this.scope.layout.set(layoutName);
    this.runLayoutAndFit(layoutName, { animate: true, duration: 1.0 });
  };

  private zoomIn = (): void => {
    this.sg?.zoomBy?.(1.3);
    this.#syncScopedViewport();
  };

  private zoomOut = (): void => {
    this.sg?.zoomBy?.(1 / 1.3);
    this.#syncScopedViewport();
  };

  private fitGraph = (): void => {
    this.userInteracted = true;
    this.adapter?.fit($graphFit.get());
    this.#syncScopedViewport();
  };

  /** After a camera change, persist the new viewport to the scoped state. */
  #syncScopedViewport(): void {
    if (!this.scope) return;
    const vp = this.adapter?.getViewport();
    if (!vp) return;
    this.scope.viewport.set({ x: vp.x, y: vp.y, zoom: vp.zoom });
  }

  /** Camera commands for a scoped view's chrome (toolbar zoom/fit). */
  commandZoomIn(): void {
    this.zoomIn();
  }

  commandZoomOut(): void {
    this.zoomOut();
  }

  commandFit(): void {
    this.fitGraph();
  }

  private panTo = ({ x, y }: { x: number; y: number }): void => {
    this.sg?.center(x, y, 0);
  };

  private searchGraph = (query: string): void => {
    if (!query.trim()) return;
    const needle = query.toLowerCase();
    const match = this.spec?.nodes.find((node) =>
      `${node.term ?? node.label ?? node.id}`.toLowerCase().includes(needle)
    );
    if (match) {
      this.adapter?.centerOn(match.id);
      this.highlightNode(match.id);
    }
  };

  private highlightNode(id: string): void {
    const node = this.sg?.getNode(id);
    if (!node) return;
    this.sg?.select(id);
    setTimeout(() => {
      if (this.sg?.selected.includes(id)) this.sg?.deselect(id);
    }, 1500);
  }

  private toggleLegend = (): void => {
    this.legendOpen = !this.legendOpen;
  };

  private togglePeek = (): void => {
    this.peekArmed = !this.peekArmed;
    if (!this.peekArmed) this.peek = null;
  };

  private toggleLasso = (): void => {
    this.lassoArmed = !this.lassoArmed;
    if (!this.lassoArmed) this.lassoPath = [];
  };

  private toggleTelemetry = (): void => {
    this.telemetry = !this.telemetry;
    if (!this.telemetry) this.clearTelemetry();
    else this.syncTelemetry();
  };

  private clearTelemetry(): void {
    const sg = this.sg;
    if (!sg) return;
    for (const id of this.telemetryNodes) {
      sg.removeNode(id);
      sg.removeEdge(id);
    }
    for (const id of [...(sg.graph.nodes.keys() as Iterable<string>)]) {
      if (id.startsWith('telemetry:')) sg.removeNode(id);
    }
    for (const id of [...(sg.graph.edges.keys() as Iterable<string>)]) {
      if (id.startsWith('telemetry:')) sg.removeEdge(id);
    }
    this.telemetryNodes.clear();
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
    for (const node of overlay.nodes) {
      this.sg.addNode(node as any);
      this.telemetryNodes.add(node.id);
    }
    for (const edge of overlay.edges) {
      this.sg.addEdge(edge as any);
      this.telemetryNodes.add(edge.id);
    }
    if (overlay.unsupported.length) {
      this.unsupportedChannelsWarning = `Unsupported channels: ${overlay.unsupported.join(', ')}`;
    }
  }

  private onCameraChange = (camera: { center: [number, number, number]; zoom: number }): void => {
    const vp = { x: camera.center[0], y: camera.center[1], zoom: camera.zoom };
    if (this.scope) {
      this.scope.viewport.set(vp);
    } else {
      $viewport.set(vp);
      persistViewport(() => vp);
      const lens = $activeLens.get();
      $lensViewport.set({ ...$lensViewport.get(), [lens]: vp });
    }
    this.minimapFrame.schedule();
  };

  private onThemeChange = (): void => {
    this.syncFrame.schedule();
  };

  protected applySync(): void {
    if (!this.adapter) return;
    if (this.activation.visibility.running === false) return;
    const spec = buildGraphViewSpec(this.dimension, this.apiNamespace, this.scope);
    this.currentSpec = spec;
    this.adapter.update(spec);
    const unsupported = this.adapter.unsupportedChannels;
    this.unsupportedChannelsWarning = unsupported.length
      ? `Unsupported channels: ${unsupported.join(', ')}`
      : null;
    const nodeCount = spec.nodes.length;
    const previousNodeCount = this.prevNodeCount;
    const firstLayout = previousNodeCount === 0;
    this.prevNodeCount = nodeCount;
    if (
      nodeCount > 0 &&
      (firstLayout || layoutRegistry.shouldRelayout(previousNodeCount, nodeCount))
    ) {
      this.runLayoutAndFit(spec.layout, {
        animate: !firstLayout,
        duration: firstLayout ? 0 : 0.8,
      });
    }
    this.reactToFocus();
    this.minimapFrame.schedule();
  }

  private reactToFocus(): void {
    const focusRef = this.scope ? (this.scope.focus.get() ?? MIND_FOCUS) : $focus.get();
    if (focusRef === MIND_FOCUS) return;
    const key = focusRef.kind === 'mind' ? 'mind' : focusKey(focusRef);
    if (key === this.focusedRef) return;
    this.focusedRef = key;
    attendFocus(focusRef, 'focus', 1.0);
    const blockId = focusRefId(focusRef);
    if (blockId && blockId !== $selectedNodeId.get()) {
      this.adapter?.centerOn(blockId);
      this.userInteracted = true;
    }
  }

  protected applyWorkspaceOps(ops: readonly WorkspaceOp[]): void {
    if (!ops.length) return;
    $workspaceGraph.set(applyOps($workspaceGraph.get(), ops));
  }

  applyWorkspaceOpsPublic(ops: readonly WorkspaceOp[]): void {
    this.applyWorkspaceOps(ops);
  }

  applyChannels(delta: Delta): void {
    this.adapter?.applyChannels(delta);
  }

  private emitMinimapSnapshot(): void {
    if (!this.adapter || this.activation.visibility.running === false) return;
    eventBus.emit('graph:minimap-snapshot', this.adapter.minimapSnapshot());
  }

  private updatePeek(): void {
    if (!this.peekArmed || this.lassoDrag) return;
    const host = this.shadowRoot?.getElementById('sg-container');
    const rect = host?.getBoundingClientRect();
    if (!rect || !this.adapter) return;
    this.peek = peekLens(this.pointerPos, this.adapter.screenNodes(), {
      radius: 96,
      zoom: 2,
      width: rect.width,
      height: rect.height,
    });
  }

  private localPoint(e: PointerEvent): Point {
    const rect = this.shadowRoot?.getElementById('sg-container')?.getBoundingClientRect();
    return [e.clientX - (rect?.left ?? 0), e.clientY - (rect?.top ?? 0)];
  }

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
    const point = this.localPoint(e);
    const last = this.lassoPath.at(-1);
    if (!last || Math.hypot(point[0] - last[0], point[1] - last[1]) >= 4) {
      this.lassoPath = [...this.lassoPath.slice(-199), point];
    }
    e.preventDefault();
    e.stopPropagation();
  };

  private onContainerPointerUpCapture = (e: PointerEvent): void => {
    if (!this.lassoDrag) return;
    this.lassoDrag = false;
    const nodes = this.adapter?.screenNodes() ?? [];
    const ids = lassoSelect(nodes, this.lassoPath);
    this.lassoPath = [];
    (e.currentTarget as HTMLElement)?.releasePointerCapture?.(e.pointerId);
    eventBus.emit('graph:lasso', { ids });
    $selectedNodeId.set(ids[0] ?? null);
    setWorkspaceSelection(ids);
    e.preventDefault();
    e.stopPropagation();
  };
}
