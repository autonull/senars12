import type { GraphEncodingRange, GraphViewSpec } from '../core/graph-view-spec';

export interface GraphLegendContent {
  readonly title: string;
  readonly rows: readonly string[];
  readonly showScale: boolean;
  readonly unknown: boolean;
}

const UNKNOWN_METRICS = new Set([
  'confidence',
  'frequency',
  'evidenceCount',
  'derivationCount',
  'goalRelevance',
  'priority',
  'weight',
]);

const scaleWord = (range: GraphEncodingRange | undefined, fallback: string): string =>
  range?.scale === 'truth' || range?.metric === 'frequency'
    ? 'truth hue'
    : range?.scale === 'categorical' || range?.metric === 'kind' || range?.metric === 'type'
      ? 'categorical'
      : (range?.scale ?? fallback);

const isUnknownCapable = (range: GraphEncodingRange | undefined): boolean =>
  Boolean(range?.metric && UNKNOWN_METRICS.has(range.metric));

/** Truthful encoding summary for the compact graph legend (network + flat views). */
export const graphEncodingLegend = (spec: GraphViewSpec): GraphLegendContent => {
  const size = spec.encoding.size;
  const color = spec.encoding.color;
  const opacity = spec.encoding.opacity;
  const edgeColor = spec.encoding.edgeColor;
  const edgeWidth = spec.encoding.edgeWidth;
  const edgeOpacity = spec.encoding.edgeOpacity;
  const sizeMetric = size?.metric ?? 'none';
  const colorMetric = color?.metric ?? 'none';
  const colorScale = scaleWord(color, 'sequential');
  const rows: string[] = [];
  if (opacity?.metric && opacity.metric !== 'none') rows.push(`Opacity: ${opacity.metric}`);
  if (spec.visualization === 'network') {
    rows.push(
      `Edges: ${edgeColor?.metric ?? 'type'} color (${scaleWord(edgeColor, 'categorical')}) · ` +
        `${edgeWidth?.metric ?? 'type'} width · ${edgeOpacity?.metric ?? 'confidence'} opacity`
    );
  }
  return {
    title: `${sizeMetric} size · ${colorMetric} color (${colorScale})`,
    rows,
    showScale: colorScale !== 'categorical' && colorMetric !== 'none',
    unknown: [size, color, opacity, edgeColor, edgeWidth, edgeOpacity].some(isUnknownCapable),
  };
};
