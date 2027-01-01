import type {
  GraphViewAccessibility,
  GraphViewAdapter,
  GraphViewCapabilities,
  GraphViewDimension,
  GraphViewEvent,
  GraphViewEventListener,
  GraphViewMinimapSnapshot,
  GraphViewScreenNode,
  GraphViewSpec,
  GraphViewViewport,
} from '../../core/graph-view-spec';
import type { Delta } from '../../modulation/types';
import { graphEncodingLegend } from '../graph-legend';
import { recencyScores } from '../minimap-model';

const SVG_NS = 'http://www.w3.org/2000/svg';

export interface FlatTile {
  readonly id: string;
  readonly label: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly rx?: number;
  readonly ry?: number;
  readonly weight: number;
  readonly confidence?: number;
  readonly frequency?: number;
  readonly contradiction: boolean;
  readonly unknown: boolean;
  readonly color?: string;
  readonly opacity?: number;
}

export const metricValue = (node: GraphViewSpec['nodes'][number], metric: string | undefined): number | undefined => {
  if (!metric) return undefined;
  if (metric === 'confidence' && typeof node.confidence === 'number') return node.confidence;
  if (metric === 'priority' && typeof node.priority === 'number') return node.priority;
  const data = node.data as Record<string, unknown> | undefined;
  const metrics = data?.metrics as Record<string, unknown> | undefined;
  const value = metrics?.[metric] ?? data?.[metric];
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
};

export const metricForLabel = (spec: GraphViewSpec): { size: string; color: string } => ({
  size: spec.encoding.size?.metric ?? 'confidence',
  color: spec.encoding.color?.metric ?? 'confidence',
});

export const readableEncoding = (spec: GraphViewSpec): string => {
  const legend = graphEncodingLegend(spec);
  return [legend.title, ...legend.rows, ...(legend.unknown ? ['◌ unknown'] : [])].join(' · ');
};

/**
 * Shared SVG adapter base for flat 2D representations (treemap/bubble). They
 * implement the same GraphViewAdapter contract as the SpaceGraphJS network
 * adapter (events, selection, focus, a11y, activation) so surfaces never
 * branch on the engine.
 */
export abstract class FlatSvgAdapter implements GraphViewAdapter {
  readonly capabilities: GraphViewCapabilities;
  protected host: HTMLElement | null = null;
  protected svg: SVGSVGElement | null = null;
  protected spec: GraphViewSpec | null = null;
  protected readonly listeners = new Set<GraphViewEventListener>();
  protected tiles: FlatTile[] = [];
  protected suspended = false;
  protected disposed = false;
  private viewport: GraphViewViewport = { x: 0, y: 0, zoom: 1 };
  private cleanup: (() => void)[] = [];

  constructor(protected readonly dimension: GraphViewDimension) {
    this.capabilities = {
      dimension,
      labels: true,
      htmlOverlays: false,
      minimap: true,
      turnMap: false,
      layouts: false,
      keyboard: true,
      touch: true,
      accessibleFallback: true,
    };
  }

  protected abstract layoutTiles(spec: GraphViewSpec, width: number, height: number): FlatTile[];

  async mount(host: HTMLElement): Promise<void> {
    if (this.disposed) return;
    this.host = host;
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('width', '100%');
    svg.setAttribute('height', '100%');
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', `${this.spec?.visualization ?? 'graph'} visualization`);
    svg.setAttribute('class', 'flat-visualization-svg');
    svg.addEventListener('click', (event) => {
      if (event.target === svg) this.emit({ type: 'background-click' });
    });
    host.appendChild(svg);
    this.svg = svg;
    const resize = (): void => this.render();
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(resize);
      observer.observe(host);
      this.cleanup.push(() => observer.disconnect());
    }
    if (this.spec) this.render();
  }

  update(spec: GraphViewSpec): void {
    this.spec = spec;
    if (!this.suspended) this.render();
  }

  applyChannels(_delta: Delta): void {
    if (!this.suspended) this.render();
  }

  subscribe(listener: GraphViewEventListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  protected emit(event: GraphViewEvent): void {
    for (const listener of this.listeners) listener(event);
  }

  focus(id: string | null): void {
    if (!id) return;
    const tile = this.tiles.find((item) => item.id === id);
    if (tile && this.svg) this.selectTile(tile.id);
  }

  centerOn(id: string | null): void {
    this.focus(id);
  }

  fit(_policy: string): void {
    this.render();
  }

  runLayout(_layoutId: string, _options?: Record<string, unknown>): void {
    this.render();
  }

  getViewport(): GraphViewViewport {
    return { ...this.viewport };
  }

  setViewport(viewport: GraphViewViewport): void {
    this.viewport = { ...viewport };
  }

  minimapSnapshot(): GraphViewMinimapSnapshot {
    const width = this.host?.clientWidth || 800;
    const height = this.host?.clientHeight || 600;
    const specNodes = new Map((this.spec?.nodes ?? []).map((node) => [node.id, node]));
    const atOf = (id: string): number | undefined => {
      const data = specNodes.get(id)?.data as Record<string, unknown> | undefined;
      const value = data?.occurrenceTime ?? data?.createdAt ?? data?.timestamp;
      return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
    };
    const recency = recencyScores(this.tiles.map((tile) => ({ id: tile.id, at: atOf(tile.id) })));
    return {
      nodes: this.tiles.map((tile) => {
        const node = specNodes.get(tile.id);
        return {
          id: tile.id,
          x: tile.x,
          y: tile.y,
          width: tile.w,
          height: tile.h,
          selected: this.spec?.selection.includes(tile.id) ?? false,
          contradiction: tile.contradiction,
          confidence: node?.confidence ?? tile.confidence,
          priority: node?.priority,
          recency: recency.get(tile.id),
        };
      }),
      edges: (this.spec?.edges ?? []).map((edge) => ({ source: edge.source, target: edge.target })),
      center: { x: width / 2, y: height / 2 },
      extent: { width, height },
    };
  }

  screenNodes(): readonly GraphViewScreenNode[] {
    return this.tiles.map((tile) => ({
      id: tile.id,
      label: tile.label,
      x: tile.x + tile.w / 2,
      y: tile.y + tile.h / 2,
      w: tile.w,
      h: tile.h,
      selected: this.spec?.selection.includes(tile.id) ?? false,
      contradiction: tile.contradiction,
    }));
  }

  accessibility(): GraphViewAccessibility {
    return {
      label: `${this.spec?.visualization ?? 'graph'} contents`,
      edgeLabel: 'Connections',
      items: (this.spec?.nodes ?? []).map((node) => ({
        id: node.id,
        label: node.label,
        kind: node.kind ?? node.nodeType,
        status: node.isContradiction ? 'contradiction' : node.status,
      })),
      edges: (this.spec?.edges ?? []).map((edge) => ({
        id: edge.id,
        source: edge.source,
        target: edge.target,
        label: `${edge.source} to ${edge.target}`,
      })),
      selected: this.spec?.selection ?? [],
    };
  }

  suspend(): void {
    this.suspended = true;
  }

  resume(): void {
    this.suspended = false;
    this.render();
  }

  dispose(): void {
    this.disposed = true;
    for (const fn of this.cleanup.splice(0)) fn();
    this.listeners.clear();
    this.svg?.remove();
    this.svg = null;
    this.host = null;
  }

  protected selectTile(id: string): void {
    this.emit({ type: 'node-click', id });
  }

  protected render(): void {
    if (!this.svg || !this.spec || this.disposed || this.suspended) return;
    const width = Math.max(this.host?.clientWidth || 800, 240);
    const height = Math.max(this.host?.clientHeight || 600, 180);
    this.tiles = this.layoutTiles(this.spec, width, height);
    const svg = this.svg;
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    svg.replaceChildren();
    this.draw(svg);
  }

  protected colorOf(tile: FlatTile, spec: GraphViewSpec): string {
    if (tile.color) return tile.color;
    if (tile.unknown) return 'var(--colors-epistemic-unknown-primary)';
    const metric = spec.encoding.color?.metric ?? 'confidence';
    if (metric === 'frequency' && tile.frequency !== undefined) {
      const hueMin = Number(getComputedStyle(document.documentElement).getPropertyValue('--colors-truth-hue-min')) || 10;
      const hueMax = Number(getComputedStyle(document.documentElement).getPropertyValue('--colors-truth-hue-max')) || 120;
      return `hsl(${Math.round(tile.frequency * (hueMax - hueMin) + hueMin)}, 70%, 50%)`;
    }
    return 'var(--colors-cognitiveLens-belief-primary)';
  }

  protected opacityOf(tile: FlatTile): number {
    if (tile.opacity !== undefined) return tile.opacity;
    if (tile.unknown) return 0.35;
    const c = tile.confidence;
    return c === undefined ? 0.55 : 0.25 + 0.75 * Math.max(0, Math.min(1, c));
  }

  protected draw(svg: SVGSVGElement): void {
    const spec = this.spec!;
    const selected = new Set(spec.selection);
    if (spec.focusId) selected.add(spec.focusId);
    for (const tile of this.tiles) {
      const group = document.createElementNS(SVG_NS, 'g');
      group.setAttribute('data-node-id', tile.id);
      group.setAttribute('class', 'flat-tile');
      group.setAttribute('tabindex', '0');
      group.setAttribute('role', 'button');
      group.setAttribute('aria-label', `${tile.label}${tile.unknown ? ' — unknown confidence' : ''}`);
      group.style.cursor = 'pointer';

      const shape = document.createElementNS(SVG_NS, tile.rx !== undefined ? 'rect' : 'circle');
      if (tile.rx !== undefined) {
        shape.setAttribute('x', String(tile.rx));
        shape.setAttribute('y', String(tile.ry ?? tile.y));
        shape.setAttribute('width', String(tile.w));
        shape.setAttribute('height', String(tile.h));
        shape.setAttribute('rx', '4');
      } else {
        shape.setAttribute('cx', String(tile.x + tile.w / 2));
        shape.setAttribute('cy', String(tile.y + tile.h / 2));
        shape.setAttribute('r', String(Math.min(tile.w, tile.h) / 2));
      }
      shape.setAttribute('fill', this.colorOf(tile, spec));
      shape.setAttribute('fill-opacity', String(this.opacityOf(tile)));
      shape.setAttribute('stroke', selected.has(tile.id) ? 'var(--colors-semantic-focus-ring)' : 'var(--colors-semantic-border-default)');
      shape.setAttribute('stroke-width', selected.has(tile.id) ? '2.5' : '1');
      group.appendChild(shape);

      if (tile.w >= 46 && tile.h >= 28) {
        const text = document.createElementNS(SVG_NS, 'text');
        text.setAttribute('x', String(tile.x + 6));
        text.setAttribute('y', String(tile.y + 18));
        text.setAttribute('fill', 'var(--colors-semantic-text-primary)');
        text.setAttribute('font-size', '11');
        text.setAttribute('font-family', 'var(--typography-fontFamilies-data)');
        text.textContent = `${tile.unknown ? '◌ ' : ''}${tile.label.slice(0, 22)}`;
        group.appendChild(text);
        const value = document.createElementNS(SVG_NS, 'title');
        const confidence = tile.confidence === undefined ? 'unknown' : tile.confidence.toFixed(2);
        value.textContent = `${tile.label} — ${tile.unknown ? 'confidence unknown' : `confidence ${confidence}`}`;
        group.appendChild(value);
      }

      group.addEventListener('click', (event) => {
        event.stopPropagation();
        this.selectTile(tile.id);
      });
      group.addEventListener('keydown', (event) => {
        const key = (event as KeyboardEvent).key;
        if (key === 'Enter' || key === ' ') {
          event.preventDefault();
          this.selectTile(tile.id);
        }
      });
      group.addEventListener('pointerenter', () => this.emit({ type: 'node-hover', id: tile.id, entered: true }));
      group.addEventListener('pointerleave', () => this.emit({ type: 'node-hover', id: tile.id, entered: false }));
      svg.appendChild(group);
    }
  }
}
