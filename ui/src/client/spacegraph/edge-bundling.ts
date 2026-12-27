/** Dense-edge rendering policy: bundle parallel pairs, honor flow edges. */

export interface EdgeLike {
  id: string;
  source: string;
  target: string;
  type?: string;
  data?: Record<string, unknown>;
}

export const BUNDLE_MIN_PARALLEL = 2;
export const MAX_BUNDLE_STRANDS = 5;

/** Direction-independent key: `a->b` and `b->a` share one bundle. */
export const edgePairKey = (source: string, target: string): string =>
  source < target ? `${source}::${target}` : `${target}::${source}`;

export function edgePairCounts(
  edges: Iterable<Pick<EdgeLike, 'source' | 'target'>>
): Map<string, number> {
  const counts = new Map<string, number>();
  for (const edge of edges) {
    const key = edgePairKey(edge.source, edge.target);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

export interface EdgeRenderSpec {
  type: string;
  data: Record<string, unknown>;
}

/**
 * Pick the renderer edge type without discarding explicit edge types. Parallel
 * pairs render as BundledEdge with one strand per link; flow-enabled edges use
 * FlowEdge; everything else keeps its declared type (default `Edge`).
 */
export function edgeRenderSpec(edge: EdgeLike, pairCount = 1): EdgeRenderSpec {
  const data = { ...(edge.data ?? {}) };
  if (edge.type && edge.type !== 'Edge') return { type: edge.type, data };
  if (data['flow.enable'] === true || data.flow === true) return { type: 'FlowEdge', data };
  if (pairCount >= BUNDLE_MIN_PARALLEL) {
    return {
      type: 'BundledEdge',
      data: {
        ...data,
        strandCount: Math.min(pairCount, MAX_BUNDLE_STRANDS),
        spread: 4 + pairCount,
      },
    };
  }
  return { type: edge.type ?? 'Edge', data };
}
