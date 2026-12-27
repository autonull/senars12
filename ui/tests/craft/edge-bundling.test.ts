import { describe, expect, it } from 'vitest';
import {
  BUNDLE_MIN_PARALLEL,
  edgePairCounts,
  edgePairKey,
  edgeRenderSpec,
  MAX_BUNDLE_STRANDS,
} from '../../src/client/spacegraph/edge-bundling';

describe('dense edge bundling', () => {
  it('treats opposite directions as the same pair', () => {
    expect(edgePairKey('a', 'b')).toBe(edgePairKey('b', 'a'));
    const counts = edgePairCounts([
      { source: 'a', target: 'b' },
      { source: 'b', target: 'a' },
      { source: 'a', target: 'c' },
    ]);
    expect(counts.get(edgePairKey('a', 'b'))).toBe(BUNDLE_MIN_PARALLEL);
    expect(counts.get(edgePairKey('a', 'c'))).toBe(1);
  });

  it('bundles parallel edges with bounded strands and spread', () => {
    const spec = edgeRenderSpec({ id: 'a->b', source: 'a', target: 'b' }, 8);
    expect(spec.type).toBe('BundledEdge');
    expect(spec.data).toMatchObject({ strandCount: MAX_BUNDLE_STRANDS, spread: 12 });
    expect(edgeRenderSpec({ id: 'a->b', source: 'a', target: 'b' }, 1).type).toBe('Edge');
  });

  it('honors explicit types and flow-enabled edges', () => {
    expect(
      edgeRenderSpec({ id: 'a->b', source: 'a', target: 'b', type: 'CurvedEdge' }, 2).type
    ).toBe('CurvedEdge');
    expect(
      edgeRenderSpec({ id: 'a->b', source: 'a', target: 'b', data: { 'flow.enable': true } }, 2)
        .type
    ).toBe('FlowEdge');
    expect(
      edgeRenderSpec({ id: 'a->b', source: 'a', target: 'b', data: { derived: true } }, 1).data
    ).toEqual({ derived: true });
  });
});
