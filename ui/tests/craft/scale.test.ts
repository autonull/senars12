import { describe, expect, it } from 'vitest';
import { matchCommands } from '../../src/client/core/command-match';
import { paletteCommands } from '../../src/client/core/commands';
import { DEFAULT_PERFORMANCE_BUDGET } from '../../src/client/core/performance-budget';
import { beliefLens } from '../../src/client/modulation/compile';
import { evaluate } from '../../src/client/modulation/evaluate';
import type { Item, Lens, View } from '../../src/client/modulation/types';
import {
  applyFocusOverlay,
  computeFocusOverlay,
  focusNeighborhood,
  glyphNodeType,
  INSTANCING_THRESHOLD,
} from '../../src/client/spacegraph/adapter-3d';
import { DEFAULT_VISIBLE_ROWS, visibleRows } from '../../src/client/utils/virtual-list';

const view: View = {
  flags: { reducedMotion: false, highContrast: false, prefersColorScheme: 'dark' },
  timeline: { t: Number.POSITIVE_INFINITY },
};

const lens: Lens = {
  id: 'belief',
  label: 'Belief',
  description: 'Color by truth frequency, opacity by confidence',
  modulation: beliefLens(),
};

const items: Item[] = Array.from({ length: 1000 }, (_, i) => ({
  id: `node-${i}`,
  priority: (i % 100) / 100,
  confidence: 0.9,
  nodeType: 'concept',
  isContradiction: i % 50 === 0,
  truth: { frequency: (i % 100) / 100, confidence: 0.9 },
}));

describe('craft: scale and frame budget (P8.3)', () => {
  it('switches to instanced glyphs above the 1000-node threshold', () => {
    expect(INSTANCING_THRESHOLD).toBe(1000);
    expect(glyphNodeType(500)).toBe('ShapeNode');
    expect(glyphNodeType(1000)).toBe('ShapeNode');
    expect(glyphNodeType(1001)).toBe('InstancedNode');
  });

  it('bounds long list rendering with a show-more slice', () => {
    const rows = Array.from({ length: 250 }, (_, i) => `row-${i}`);
    const slice = visibleRows(rows, DEFAULT_VISIBLE_ROWS);
    expect(slice.items.length).toBe(100);
    expect(slice.hidden).toBe(150);
    expect(slice.next).toBe(200);
    expect(visibleRows(rows, slice.next).items.length).toBe(200);
  });

  it('completes a 1000-node modulation + focus cycle within the frame budget', () => {
    const budget = DEFAULT_PERFORMANCE_BUDGET.graphRenderMs.find((b) => b.nodes === 1000)!;
    const edges = items.slice(1).map((item, i) => ({ source: `node-${i}`, target: item.id }));
    const graph = {
      graph: {
        nodes: new Map(
          items.map((item) => [
            item.id,
            { object: { material: { opacity: 1, needsUpdate: false } }, domElement: { style: { opacity: '1' } } },
          ])
        ),
        edges: new Map(),
      },
    };
    const neighbors = focusNeighborhood('node-0', edges);
    expect(neighbors.size).toBe(1);

    // Warm-up keeps cold JIT compilation out of the measured steady-state cycle.
    evaluate(items.slice(0, 100), lens, view);
    computeFocusOverlay(items.map((i) => i.id), 'node-0', neighbors);

    const start = performance.now();
    const delta = evaluate(items, lens, view);
    const stops = computeFocusOverlay(
      items.map((i) => i.id),
      'node-0',
      neighbors
    );
    for (const [id, opacity] of stops) {
      const node = graph.graph.nodes.get(id)!;
      node.object.material.opacity = opacity;
      node.domElement.style.opacity = String(opacity);
    }
    applyFocusOverlay(graph, 'node-0', neighbors);
    const palette = matchCommands(paletteCommands(), 'knowledge');
    const elapsed = performance.now() - start;

    expect(delta.size).toBeGreaterThan(0);
    expect(stops.size).toBe(1000);
    expect(palette.length).toBeGreaterThan(0);
    expect(elapsed, `1000-node cycle took ${elapsed.toFixed(1)}ms`).toBeLessThan(budget.maxMs);
  });
});
