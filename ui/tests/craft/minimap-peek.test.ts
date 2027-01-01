import { afterEach, describe, expect, it } from 'vitest';
import '../../src/client/components/graph-minimap';
import { eventBus } from '../../src/client/core/events';
import { lassoPathData, lassoSelect, peekLens, pointInPolygon } from '../../src/client/spacegraph/graph-peek';
import {
  buildMinimapLayout,
  heatValue,
  minimapNodeAt,
  minimapToWorld,
  recencyScores,
  type MinimapSnapshot,
} from '../../src/client/spacegraph/minimap-model';

afterEach(() => {
  document.body.innerHTML = '';
});

const snapshot: MinimapSnapshot = {
  nodes: [
    { id: 'card', x: 0, y: 0, width: 192, height: 64, dom: true },
    { id: 'glyph', x: 100, y: 80, width: 20, height: 20 },
  ],
  edges: [{ source: 'card', target: 'glyph' }],
  center: { x: 50, y: 40 },
  extent: { width: 400, height: 300 },
};

describe('DOM-aware minimap model', () => {
  it('projects DOM card rects and glyphs within bounds with an invertible mapping', () => {
    const layout = buildMinimapLayout(snapshot, 160);
    expect(layout.nodes.length).toBe(2);
    expect(layout.edges.length).toBe(1);
    for (const n of layout.nodes) {
      expect(n.px).toBeGreaterThanOrEqual(0);
      expect(n.py).toBeGreaterThanOrEqual(0);
      expect(n.px + n.pw).toBeLessThanOrEqual(160);
      expect(n.py + n.ph).toBeLessThanOrEqual(160);
    }
    const card = layout.nodes.find((n) => n.id === 'card')!;
    const glyph = layout.nodes.find((n) => n.id === 'glyph')!;
    expect(card.dom).toBe(true);
    expect(card.pw).toBeGreaterThan(glyph.pw);
    const world = minimapToWorld(card.px + card.pw / 2, card.py + card.ph / 2, layout);
    expect(world.x).toBeCloseTo(0, 5);
    expect(world.y).toBeCloseTo(0, 5);
    expect(layout.viewport.width).toBeGreaterThan(0);
    expect(layout.viewport.height).toBeGreaterThan(0);
  });

  it('picks the topmost node under a minimap point', () => {
    const layout = buildMinimapLayout(snapshot, 160);
    const card = layout.nodes.find((n) => n.id === 'card')!;
    expect(minimapNodeAt(card.px + card.pw / 2, card.py + card.ph / 2, layout)?.id).toBe('card');
    expect(minimapNodeAt(0, 0, layout)).toBeNull();
  });

  it('handles an empty graph without NaN projection', () => {
    const layout = buildMinimapLayout({ nodes: [], edges: [], center: { x: 0, y: 0 }, extent: { width: 0, height: 0 } }, 160);
    expect(Number.isFinite(layout.scale)).toBe(true);
    expect(Number.isFinite(layout.viewport.x)).toBe(true);
  });

  it('updates from graph snapshots and pans/selects on pointer interaction', async () => {
    const el = document.createElement('graph-minimap') as HTMLElement & { updateComplete: Promise<boolean> };
    document.body.appendChild(el);
    await el.updateComplete;
    eventBus.emit('graph:minimap-toggle');
    await el.updateComplete;
    eventBus.emit('graph:minimap-snapshot', snapshot);

    const pans: Array<{ x: number; y: number }> = [];
    const selected: string[] = [];
    const offPan = eventBus.on('graph:pan-to', (pos) => pans.push(pos));
    const offSelect = eventBus.on('graph:node-select', ({ id }) => selected.push(id));
    const canvas = el.shadowRoot?.querySelector('canvas') as HTMLCanvasElement;
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    const layout = buildMinimapLayout(snapshot, 160);
    const card = layout.nodes.find((n) => n.id === 'card')!;
    canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 160, height: 160 }) as DOMRect;
    canvas.setPointerCapture = () => {};
    canvas.releasePointerCapture = () => {};
    const cx = card.px + card.pw / 2;
    const cy = card.py + card.ph / 2;
    canvas.dispatchEvent(new PointerEvent('pointerdown', { button: 0, clientX: cx, clientY: cy }));
    canvas.dispatchEvent(new PointerEvent('pointerup', { button: 0, clientX: cx, clientY: cy }));

    expect(pans.length).toBeGreaterThan(0);
    expect(selected).toEqual(['card']);
    offPan();
    offSelect();
  });
});

describe('minimap heat mode', () => {
  it('normalizes confidence, priority and recency readings', () => {
    const node = { id: 'a', x: 0, y: 0, confidence: 0.7, priority: 1.4, recency: -0.2 };
    expect(heatValue(node, 'off')).toBeUndefined();
    expect(heatValue(node, 'confidence')).toBeCloseTo(0.7);
    expect(heatValue(node, 'priority')).toBe(1);
    expect(heatValue(node, 'recency')).toBe(0);
    const scores = recencyScores([
      { id: 'old', at: 10 },
      { id: 'mid', at: 20 },
      { id: 'new', at: 30 },
    ]);
    expect(scores.get('old')).toBe(0);
    expect(scores.get('mid')).toBeCloseTo(0.5);
    expect(scores.get('new')).toBe(1);
  });

  it('cycles heat modes with a legend in the minimap', async () => {
    const el = document.createElement('graph-minimap') as HTMLElement & { updateComplete: Promise<boolean> };
    document.body.appendChild(el);
    await el.updateComplete;
    eventBus.emit('graph:minimap-toggle');
    await el.updateComplete;
    const heat = el.shadowRoot?.querySelector<HTMLButtonElement>('[data-action="minimap-heat"]');
    expect(heat?.getAttribute('aria-pressed')).toBe('false');
    expect(el.shadowRoot?.querySelector('[data-action="minimap-heat-legend"]')).toBeNull();
    heat!.click();
    await el.updateComplete;
    expect(heat?.getAttribute('aria-pressed')).toBe('true');
    const legend = el.shadowRoot?.querySelector('[data-action="minimap-heat-legend"]');
    expect(legend?.textContent).toContain('Confidence');
    heat!.click();
    await el.updateComplete;
    expect(legend?.textContent).toContain('Priority');
  });
});

describe('hover magnifier and lasso', () => {
  const nodes = [
    { id: 'a', label: 'A', x: 40, y: 40, w: 30, h: 20 },
    { id: 'b', label: 'B', x: 70, y: 50, w: 30, h: 20 },
    { id: 'far', label: 'Far', x: 500, y: 500, w: 30, h: 20 },
  ];

  it('clamps the lens inside the viewport and magnifies only nearby nodes', () => {
    const lens = peekLens([20, 20], nodes, { radius: 96, zoom: 2, width: 400, height: 400 });
    expect(lens.x).toBe(96);
    expect(lens.y).toBe(96);
    expect(lens.items.map((n) => n.id)).toEqual(['a', 'b']);
    expect(lens.items[0]!.pw).toBe(60);
  });

  it('selects only node centers inside the lasso polygon', () => {
    const path: Array<readonly [number, number]> = [[20, 20], [100, 20], [100, 80], [20, 80]];
    expect(pointInPolygon([40, 40], path)).toBe(true);
    expect(lassoSelect(nodes, path)).toEqual(['a', 'b']);
    expect(lassoSelect(nodes, path.slice(0, 2))).toEqual([]);
    expect(lassoPathData(path)).toBe('M20.0,20.0L100.0,20.0L100.0,80.0L20.0,80.0Z');
  });
});
