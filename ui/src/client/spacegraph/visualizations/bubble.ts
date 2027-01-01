import type { GraphViewSpec } from '../../core/graph-view-spec';
import { registerGraphVisualization } from '../../core/graph-view-spec';
import { edgeDegrees, nodeColor, nodeOpacity } from '../graph-encoding';
import { FlatSvgAdapter, metricValue, type FlatTile } from './flat-base';

const PADDING = 12;
const UNKNOWN_WEIGHT = 0.08;

interface Placed {
  readonly x: number;
  readonly y: number;
  readonly r: number;
}

const overlaps = (a: Placed, b: Placed): boolean =>
  Math.hypot(a.x - b.x, a.y - b.y) < a.r + b.r + 2;

export class BubbleAdapter extends FlatSvgAdapter {
  protected override layoutTiles(spec: GraphViewSpec, width: number, height: number): FlatTile[] {
    const degrees = edgeDegrees(spec.edges);
    const nodes = spec.nodes
      .filter((node) => node.visible !== false)
      .map((node) => {
        const value = metricValue(node, spec.encoding.size?.metric ?? 'confidence');
        return {
          node,
          weight: value === undefined ? UNKNOWN_WEIGHT : Math.max(value, 0.02),
          unknown: value === undefined,
        };
      })
      .sort((a, b) => b.weight - a.weight || a.node.id.localeCompare(b.node.id));
    if (nodes.length === 0) return [];
    const usableW = Math.max(width - PADDING * 2, 1);
    const usableH = Math.max(height - PADDING * 2, 1);
    const maxWeight = Math.max(...nodes.map((item) => item.weight), 0.01);
    const base = Math.max(10, Math.min(usableW, usableH) / 12);
    const placed: Placed[] = [];
    const out: FlatTile[] = [];
    const cx = width / 2;
    const cy = height / 2;
    for (let i = 0; i < nodes.length; i++) {
      const item = nodes[i]!;
      const r = Math.min(base * Math.sqrt(item.weight / maxWeight) * 2.4, Math.min(usableW, usableH) / 2.4);
      const angle = i * 2.399963229728653;
      let placedCircle: Placed | undefined;
      for (let step = 0; step < 400; step++) {
        const dist = step * Math.max(4, r * 0.4);
        const candidate: Placed = {
          x: cx + Math.cos(angle) * dist,
          y: cy + Math.sin(angle) * dist,
          r,
        };
        if (
          candidate.x - r < PADDING ||
          candidate.y - r < PADDING ||
          candidate.x + r > width - PADDING ||
          candidate.y + r > height - PADDING
        ) {
          if (step > 20) break;
          continue;
        }
        if (placed.every((other) => !overlaps(candidate, other))) {
          placedCircle = candidate;
          break;
        }
      }
      if (!placedCircle) {
        const fallback: Placed = {
          x: PADDING + r + ((i * 53) % Math.max(usableW - r * 2, 1)),
          y: PADDING + r + ((i * 37) % Math.max(usableH - r * 2, 1)),
          r,
        };
        placedCircle = fallback;
      }
      placed.push(placedCircle);
      out.push({
        id: item.node.id,
        label: item.node.label,
        x: placedCircle.x - r,
        y: placedCircle.y - r,
        w: r * 2,
        h: r * 2,
        weight: item.weight,
        confidence: item.node.confidence,
        frequency: metricValue(item.node, 'frequency'),
        contradiction: item.node.isContradiction === true,
        unknown: item.unknown,
        ...(item.unknown
          ? {}
          : { color: nodeColor(item.node, spec.encoding.color, degrees.get(item.node.id) ?? 0) }),
        opacity: nodeOpacity(item.node, spec.encoding.opacity),
      });
    }
    return out;
  }
}

registerGraphVisualization({
  id: 'bubble',
  label: 'Bubble',
  dimension: '2d',
  capabilities: ['labels', 'selection', 'keyboard', 'touch'],
  defaultEncodings: {
    size: { metric: 'confidence' },
    color: { metric: 'confidence', scale: 'sequential' },
  },
  createAdapter: (dimension) => new BubbleAdapter(dimension),
});
