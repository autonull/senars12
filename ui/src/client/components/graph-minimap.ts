import { css, html } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { $graphEdges, $graphNodes, $selectedNodeId, $shell, $viewport, BaseComponent, eventBus } from '../core/index';
import { getViewScope, type ViewScope } from '../core/view-scope';
import {
  buildMinimapLayout,
  minimapNodeAt,
  minimapToWorld,
  type MinimapLayout,
  type MinimapSnapshot,
} from '../spacegraph/minimap-model';
import { cssToken, theme } from '../utils/theme';

const MINIMAP_SIZE = 160;
const PADDING = 10;

/** Deterministic fallback position for a node with no layout: an FNV-1a hash of its id. */
function hashPosition(id: string): number {
  let hash = 2166136261;
  for (let i = 0; i < id.length; i++) {
    hash ^= id.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (((hash >>> 0) % 1000) / 1000) * 400 - 200;
}

@customElement('graph-minimap')
export class GraphMinimap extends BaseComponent {
  static override styles = css`
    :host {
      display: block;
      position: absolute;
      bottom: var(--spacing-scale-3);
      right: var(--spacing-scale-3);
      z-index: var(--zIndex-layers-popover);
    }
    .minimap-container {
      position: relative;
      background: var(--colors-semantic-bg-panel-solid);
      border: 1px solid var(--colors-semantic-border-default);
      border-radius: var(--borderRadius-component-panel);
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
      overflow: hidden;
    }
    .minimap-toggle, .minimap-hide {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 28px;
      height: 28px;
      background: var(--colors-semantic-bg-panel-solid);
      border: 1px solid var(--colors-semantic-border-subtle);
      border-radius: var(--borderRadius-component-button);
      color: var(--colors-semantic-text-muted);
      cursor: pointer;
      font-size: 0.7rem;
      transition: var(--transitions-fast);
    }
    .minimap-toggle:hover, .minimap-hide:hover {
      color: var(--colors-semantic-accent-primary);
      border-color: var(--colors-semantic-accent-primary);
    }
    .minimap-hide {
      position: absolute;
      top: 4px;
      right: 4px;
      background: var(--colors-semantic-bg-panel-solid);
    }
    canvas { display: block; cursor: grab; touch-action: none; }
    canvas:active { cursor: grabbing; }
  `;
  @state() private visible = false;
  @property({ type: String, attribute: 'view-id' }) viewId?: string;
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private snapshot: MinimapSnapshot | null = null;
  private layout: MinimapLayout | null = null;
  private dragging = false;
  private dragNodeId: string | null = null;
  private scope?: ViewScope;
  #lastMinimapMode: string | undefined;

  private readonly toggleVisible = (): void => {
    this.visible = !this.visible;
    this.scheduleDraw();
  };

  private readonly onSnapshot = (snapshot: MinimapSnapshot): void => {
    this.snapshot = snapshot;
    this.scheduleDraw();
  };

  override connectedCallback() {
    super.connectedCallback();
    if (this.viewId) {
      this.scope = getViewScope(this.viewId);
      this.watchWith(this.scope.viewport, () => this.scheduleDraw());
      this.watchWith(this.scope.selectedNodeId, () => this.scheduleDraw());
    } else {
      this.watchWith($viewport, () => this.scheduleDraw());
      this.watchWith($selectedNodeId, () => this.scheduleDraw());
    }
    this.watchWith($graphNodes, () => this.scheduleDraw());
    this.watchWith($graphEdges, () => this.scheduleDraw());
    this.watchWith($shell, (shell) => {
      if (this.#lastMinimapMode === shell.minimap) return;
      this.#lastMinimapMode = shell.minimap;
      this.visible = shell.minimap === 'open';
      this.scheduleDraw();
    });
    eventBus.on('graph:minimap-toggle', this.toggleVisible);
    eventBus.on('graph:minimap-snapshot', this.onSnapshot);
  }

  override disconnectedCallback() {
    super.disconnectedCallback();
    eventBus.off('graph:minimap-toggle', this.toggleVisible);
    eventBus.off('graph:minimap-snapshot', this.onSnapshot);
  }

  private ensureCanvas(): void {
    const canvas = this.shadowRoot?.getElementById('minimap-canvas') as HTMLCanvasElement | null;
    if (canvas === this.canvas) return;
    const ctx = canvas?.getContext('2d');
    this.canvas = canvas;
    this.ctx = typeof ctx?.strokeRect === 'function' ? ctx : null;
  }

  override updated() {
    this.ensureCanvas();
  }

  override render() {
    return html`
      ${
        this.visible
          ? html`
        <div class="minimap-container" role="group" aria-label="Graph minimap">
          <canvas id="minimap-canvas" width=${MINIMAP_SIZE} height=${MINIMAP_SIZE}
            @pointerdown=${this.onPointerDown} @pointermove=${this.onPointerMove}
            @pointerup=${this.onPointerUp} @pointercancel=${this.onPointerUp}></canvas>
          <button class="minimap-hide" title="Hide minimap" aria-label="Hide minimap"
            @click=${() => eventBus.emit('graph:minimap-toggle')}>×</button>
        </div>
      `
          : html`
        <button class="minimap-toggle" @click=${() => eventBus.emit('graph:minimap-toggle')} title="Show minimap"
          aria-label="Show minimap">
          <s-icon name="map" size="14"></s-icon>
        </button>
      `
      }
    `;
  }

  private scheduleDraw() {
    if (!this.visible) return;
    this.layout = buildMinimapLayout(this.snapshot ?? this.legacySnapshot(), MINIMAP_SIZE, PADDING);
    requestAnimationFrame(() => this.draw());
  }

  private legacySnapshot(): MinimapSnapshot {
    const nodes = $graphNodes.get();
    const edges = $graphEdges.get();
    const vp = this.scope ? this.scope.viewport.get() : $viewport.get();
    const center = { x: vp.x, y: vp.y };
    const extent = { width: 600 / Math.max(vp.zoom, 0.05), height: 600 / Math.max(vp.zoom, 0.05) };
    return {
      nodes: [...nodes].map(([id, n]) => ({
        id,
        x: n.layout?.x ?? hashPosition(id),
        y: n.layout?.y ?? hashPosition(`${id}:y`),
        width: 24,
        height: 24,
        selected: (this.scope ? this.scope.selectedNodeId.get() : $selectedNodeId.get()) === id,
        contradiction: n.isContradiction,
      })),
      edges: [...edges].map(([, e]) => ({ source: e.source, target: e.target })),
      center,
      extent,
    };
  }

  private draw() {
    this.ensureCanvas();
    if (!this.canvas || !this.ctx || !this.layout) return;
    const ctx = this.ctx;
    const w = MINIMAP_SIZE;
    const layout = this.layout;
    const selectedId = this.scope ? this.scope.selectedNodeId.get() : $selectedNodeId.get();
    this.canvas.width = w;
    this.canvas.height = w;
    ctx.clearRect(0, 0, w, w);
    ctx.fillStyle = cssToken('--colors-semantic-bg-base', theme.colors.void);
    ctx.fillRect(0, 0, w, w);

    ctx.strokeStyle = cssToken('--colors-semantic-border-subtle', theme.colors.borderDim);
    ctx.lineWidth = 0.5;
    for (const e of layout.edges) {
      ctx.beginPath();
      ctx.moveTo(e.x1, e.y1);
      ctx.lineTo(e.x2, e.y2);
      ctx.stroke();
    }

    for (const n of layout.nodes) {
      const selected = n.selected || n.id === selectedId;
      ctx.fillStyle = n.contradiction ? theme.colors.accentAmber : n.dom ? theme.colors.panelHover : theme.colors.accentCyan;
      ctx.strokeStyle = selected ? theme.colors.accentCyan : cssToken('--colors-semantic-border-default', theme.colors.borderDefault);
      ctx.lineWidth = selected ? 1.5 : 0.6;
      if (n.dom) {
        ctx.fillRect(n.px, n.py, n.pw, n.ph);
        ctx.strokeRect(n.px, n.py, n.pw, n.ph);
      } else {
        ctx.beginPath();
        ctx.arc(n.px + n.pw / 2, n.py + n.ph / 2, Math.max(1.5, n.pw / 2), 0, Math.PI * 2);
        ctx.fill();
        if (selected) ctx.stroke();
      }
    }

    const vp = layout.viewport;
    ctx.strokeStyle = theme.colors.accentCyan;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([3, 3]);
    ctx.strokeRect(vp.x, vp.y, vp.width, vp.height);
    ctx.setLineDash([]);
  }

  private pointOf(e: PointerEvent): { x: number; y: number } {
    const rect = this.canvas?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return {
      x: ((e.clientX - rect.left) / rect.width) * MINIMAP_SIZE,
      y: ((e.clientY - rect.top) / rect.height) * MINIMAP_SIZE,
    };
  }

  private navigate(px: number, py: number): void {
    if (!this.layout) return;
    const world = minimapToWorld(px, py, this.layout);
    eventBus.emit('graph:pan-to', world);
  }

  private onPointerDown = (e: PointerEvent): void => {
    this.ensureCanvas();
    if (!this.canvas || e.button !== 0) return;
    this.dragging = true;
    this.canvas.setPointerCapture(e.pointerId);
    const p = this.pointOf(e);
    const hit = this.layout ? minimapNodeAt(p.x, p.y, this.layout) : null;
    this.dragNodeId = hit?.id ?? null;
    this.navigate(p.x, p.y);
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (!this.dragging || !this.layout) return;
    const p = this.pointOf(e);
    if (this.dragNodeId) {
      const node = this.layout.nodes.find((n) => n.id === this.dragNodeId);
      if (node) this.navigate(node.x, node.y);
      return;
    }
    this.navigate(p.x, p.y);
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (!this.dragging) return;
    this.dragging = false;
    this.canvas?.releasePointerCapture(e.pointerId);
    if (this.dragNodeId) eventBus.emit('graph:node-select', { id: this.dragNodeId });
    this.dragNodeId = null;
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'graph-minimap': GraphMinimap;
  }
}
