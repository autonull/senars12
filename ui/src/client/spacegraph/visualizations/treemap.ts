import type { GraphViewSpec } from '../../core/graph-view-spec';
import { registerGraphVisualization } from '../../core/graph-view-spec';
import { edgeDegrees, nodeColor, nodeOpacity } from '../graph-encoding';
import { FlatSvgAdapter, metricValue, type FlatTile } from './flat-base';

const PADDING = 8;
const UNKNOWN_WEIGHT = 0.08;

interface Weighted {
  readonly node: GraphViewSpec['nodes'][number];
  readonly weight: number;
  readonly unknown: boolean;
}

const splitHalf = (items: readonly Weighted[], total: number): number => {
  let acc = 0;
  let index = 1;
  for (let i = 0; i < items.length - 1; i++) {
    acc += items[i]!.weight;
    index = i + 1;
    if (acc >= total / 2) break;
  }
  return Math.min(Math.max(index, 1), items.length - 1);
};

const layoutRect = (
  items: readonly Weighted[],
  x: number,
  y: number,
  w: number,
  h: number,
  out: FlatTile[],
  horizontal: boolean,
  style: (node: GraphViewSpec['nodes'][number], unknown: boolean) => Pick<FlatTile, 'color' | 'opacity'>
): void => {
  if (items.length === 0) return;
  if (items.length === 1) {
    const item = items[0]!;
    out.push({
      id: item.node.id,
      label: item.node.label,
      x,
      y,
      w,
      h,
      rx: x,
      ry: y,
      weight: item.weight,
      confidence: item.node.confidence,
      frequency: metricValue(item.node, 'frequency'),
      contradiction: item.node.isContradiction === true,
      unknown: item.unknown,
      ...style(item.node, item.unknown),
    });
    return;
  }
  const total = items.reduce((sum, item) => sum + item.weight, 0) || 1;
  const split = splitHalf(items, total);
  const first = items.slice(0, split);
  const second = items.slice(split);
  const firstTotal = first.reduce((sum, item) => sum + item.weight, 0) || 1;
  const secondTotal = second.reduce((sum, item) => sum + item.weight, 0) || 1;
  const ratio = firstTotal / (firstTotal + secondTotal);
  if (horizontal) {
    const firstW = w * ratio;
    layoutRect(first, x, y, firstW, h, out, false, style);
    layoutRect(second, x + firstW, y, w - firstW, h, out, false, style);
  } else {
    const firstH = h * ratio;
    layoutRect(first, x, y, w, firstH, out, true, style);
    layoutRect(second, x, y + firstH, w, h - firstH, out, true, style);
  }
};

export class TreemapAdapter extends FlatSvgAdapter {
  protected override layoutTiles(spec: GraphViewSpec, width: number, height: number): FlatTile[] {
    const nodes = spec.nodes.filter((node) => node.visible !== false);
    const degrees = edgeDegrees(spec.edges);
    const metric = spec.encoding.size?.metric ?? 'confidence';
    const weighted: Weighted[] = nodes
      .map((node) => {
        const value = metricValue(node, metric);
        return {
          node,
          weight: value === undefined ? UNKNOWN_WEIGHT : Math.max(value, 0.02),
          unknown: value === undefined,
        };
      })
      .sort((a, b) => b.weight - a.weight || a.node.id.localeCompare(b.node.id));
    const out: FlatTile[] = [];
    const style = (node: GraphViewSpec['nodes'][number], unknown: boolean) => ({
      color: unknown ? undefined : nodeColor(node, spec.encoding.color, degrees.get(node.id) ?? 0),
      opacity: nodeOpacity(node, spec.encoding.opacity),
    });
    layoutRect(
      weighted,
      PADDING,
      PADDING,
      Math.max(width - PADDING * 2, 1),
      Math.max(height - PADDING * 2, 1),
      out,
      width >= height,
      style
    );
    return out;
  }
}

registerGraphVisualization({
  id: 'treemap',
  label: 'Treemap',
  dimension: '2d',
  capabilities: ['labels', 'selection', 'keyboard', 'touch'],
  defaultEncodings: {
    size: { metric: 'confidence' },
    color: { metric: 'confidence', scale: 'sequential' },
  },
  createAdapter: (dimension) => new TreemapAdapter(dimension),
});
