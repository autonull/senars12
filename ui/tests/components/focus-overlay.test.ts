import { describe, expect, it } from 'vitest';
import {
  applyFocusOverlay,
  computeFocusOverlay,
  FOCUS_OPACITY_STOPS,
  focusNeighborhood,
} from '../../src/client/spacegraph/adapter-3d';

describe('focus overlay legibility', () => {
  it('computes one-hop neighborhood across directed edges', () => {
    const neighbors = focusNeighborhood('a', [
      { source: 'a', target: 'b' },
      { source: 'c', target: 'a' },
      { source: 'b', target: 'd' },
    ]);
    expect([...neighbors].sort()).toEqual(['b', 'c']);
  });

  it('keeps focus at full opacity and dims non-neighbors to the legible floor', () => {
    const stops = computeFocusOverlay(['a', 'b', 'c', 'd'], 'a', new Set(['b']));
    expect(stops.get('a')).toBe(FOCUS_OPACITY_STOPS.focus);
    expect(stops.get('b')).toBe(FOCUS_OPACITY_STOPS.neighbor);
    expect(stops.get('c')).toBe(FOCUS_OPACITY_STOPS.outside);
    expect(stops.get('d')).toBe(FOCUS_OPACITY_STOPS.outside);
    expect(FOCUS_OPACITY_STOPS.outside).toBeGreaterThan(0.3);
    expect(computeFocusOverlay(['a'], null)).toEqual(new Map());
  });

  it('applies stops to WebGL materials and DOM cards, plus incident edges', () => {
    const node = (id: string) => ({
      object: { material: { opacity: 1, needsUpdate: false } },
      domElement: { style: { opacity: '1' } },
      data: {},
    });
    const edge = (source: string, target: string) => ({
      source: { id: source },
      target: { id: target },
      object: { material: { opacity: 1, needsUpdate: false } },
    });
    const sg = {
      graph: {
        nodes: new Map([
          ['a', node('a')],
          ['b', node('b')],
          ['far', node('far')],
        ]),
        edges: new Map([
          ['a->b', edge('a', 'b')],
          ['b->far', edge('b', 'far')],
        ]),
      },
    };
    applyFocusOverlay(sg, 'a', focusNeighborhood('a', [{ source: 'a', target: 'b' }]));
    expect(sg.graph.nodes.get('a')?.object.material.opacity).toBe(1);
    expect(sg.graph.nodes.get('b')?.domElement.style.opacity).toBe('0.85');
    expect(sg.graph.nodes.get('far')?.domElement.style.opacity).toBe('0.35');
    expect(sg.graph.edges.get('a->b')?.object.material.opacity).toBe(0.85);
    expect(sg.graph.edges.get('b->far')?.object.material.opacity).toBe(0.25);
  });
});
