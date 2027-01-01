import type {
  GraphEncodingRange,
  GraphEncodingSpec,
  GraphViewEdge,
  GraphViewNode,
} from '../core/graph-view-spec';
import { token, truthColor, unknownTruthColor } from '../utils/theme';

const clamp01 = (value: number): number => Math.min(Math.max(value, 0), 1);

const numeric = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) ? value : undefined;

const dataOf = (value: { readonly data?: Readonly<Record<string, unknown>> }) =>
  value.data as Record<string, unknown> | undefined;

const metricSource = (value: { readonly data?: Readonly<Record<string, unknown>> }) => {
  const data = dataOf(value);
  const metrics = data?.metrics as Record<string, unknown> | undefined;
  return { data, metrics };
};

const nodeMetric = (node: GraphViewNode, metric: string, degree = 0): number | undefined => {
  if (metric === 'degree') return degree;
  if (metric === 'confidence') return numeric(node.confidence);
  if (metric === 'priority') return numeric(node.priority);
  if (metric === 'contradiction') return node.isContradiction ? 1 : 0;
  const { data, metrics } = metricSource(node);
  const truth = data?.truth as Record<string, unknown> | undefined;
  const candidates: Record<string, unknown> = {
    frequency: metrics?.frequency ?? truth?.frequency,
    evidenceCount: metrics?.evidenceCount ?? truth?.evidence,
    derivationCount: metrics?.derivationCount,
    goalRelevance: metrics?.goalRelevance ?? data?.goalRelevance,
  };
  return numeric(candidates[metric]);
};

const edgeMetric = (edge: GraphViewEdge, metric: string): number | undefined => {
  const { data, metrics } = metricSource(edge);
  if (metric === 'confidence') return numeric(data?.confidence);
  if (metric === 'weight') return numeric(data?.weight) ?? numeric(data?.strength);
  if (metric === 'frequency') return numeric(data?.frequency) ?? numeric(metrics?.frequency);
  if (metric === 'evidenceCount') return numeric(data?.evidenceCount) ?? numeric(metrics?.evidenceCount);
  if (metric === 'derivationCount') {
    return numeric(data?.derivationCount) ?? numeric(metrics?.derivationCount);
  }
  return undefined;
};

export const KIND_TOKEN: Readonly<Record<string, string>> = {
  concept: 'colors.cognitiveLens.belief.primary',
  claim: 'colors.cognitiveLens.belief.primary',
  belief: 'colors.cognitiveLens.belief.primary',
  derived: 'colors.source.nal.primary',
  goal: 'colors.cognitiveLens.goal.primary',
  contradiction: 'colors.cognitiveLens.contradiction.primary',
  question: 'colors.surfaceKind.graph.primary',
  answer: 'colors.primitive.success',
  'metta-atom': 'colors.source.nal.primary',
  'metta-skill': 'colors.source.nal.primary',
  event: 'colors.source.lm.primary',
  trace: 'colors.source.lm.primary',
  derivation: 'colors.surfaceKind.config.primary',
  'derivation-record': 'colors.surfaceKind.config.primary',
  'gate-decision': 'colors.cognitiveLens.contradiction.primary',
  budget: 'colors.surfaceKind.config.primary',
  'tool-call': 'colors.surfaceKind.config.primary',
  'tool-result': 'colors.surfaceKind.config.primary',
  command: 'colors.surfaceKind.config.dim',
  'config-change': 'colors.surfaceKind.config.dim',
  error: 'colors.primitive.error',
  table: 'colors.surfaceKind.knowledge.primary',
  chart: 'colors.surfaceKind.graph.primary',
  code: 'colors.primitive.success',
  math: 'colors.surfaceKind.config.dim',
  image: 'colors.surfaceKind.notebook.primary',
  diagram: 'colors.surfaceKind.notebook.primary',
  turn: 'colors.surfaceKind.notebook.primary',
  heading: 'colors.surfaceKind.notebook.dim',
  section: 'colors.surfaceKind.notebook.dim',
  paragraph: 'colors.semantic.text-muted',
  list: 'colors.semantic.text-muted',
  citation: 'colors.semantic.text-muted',
  raw: 'colors.semantic.text-muted',
};

export const kindColor = (kind: string | undefined): string =>
  token(KIND_TOKEN[kind ?? ''] ?? 'colors.semantic.text-muted');

const KIND_SHAPE: Readonly<Record<string, string>> = {
  contradiction: 'box',
  goal: 'cone',
  claim: 'cylinder',
  derived: 'cylinder',
  question: 'torus',
  'metta-atom': 'ring',
  'metta-skill': 'torus',
  derivation: 'box',
  'derivation-record': 'box',
  'gate-decision': 'box',
  answer: 'cylinder',
  event: 'ring',
};

export const kindShape = (kind: string | undefined): string => KIND_SHAPE[kind ?? ''] ?? 'sphere';

const parseHex = (hex: string): [number, number, number] | undefined => {
  const match = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (!match) return undefined;
  const value = Number.parseInt(match[1]!, 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
};

const mixHex = (from: string, to: string, t: number): string => {
  const a = parseHex(from);
  const b = parseHex(to);
  if (!a || !b) return t >= 0.5 ? to : from;
  const channel = (index: number): string =>
    Math.round(a[index]! + (b[index]! - a[index]!) * clamp01(t))
      .toString(16)
      .padStart(2, '0');
  return `#${channel(0)}${channel(1)}${channel(2)}`;
};

const SEQUENTIAL_TOKENS: Readonly<Record<string, readonly [string, string]>> = {
  confidence: ['colors.primitive.belief-dim', 'colors.primitive.belief'],
  priority: ['colors.surfaceKind.config.dim', 'colors.surfaceKind.config.primary'],
  evidenceCount: ['colors.source.nal.dim', 'colors.source.nal.primary'],
  derivationCount: ['colors.surfaceKind.notebook.dim', 'colors.surfaceKind.notebook.primary'],
  degree: ['colors.surfaceKind.graph.dim', 'colors.surfaceKind.graph.primary'],
  goalRelevance: ['colors.cognitiveLens.goal.dim', 'colors.cognitiveLens.goal.primary'],
  weight: ['colors.semantic.text-muted', 'colors.semantic.text-primary'],
};

const sequentialColor = (metric: string, value: number | undefined): string => {
  if (value === undefined) return token('colors.epistemic.unknown.primary');
  const [from, to] = SEQUENTIAL_TOKENS[metric] ?? SEQUENTIAL_TOKENS.confidence!;
  return mixHex(token(from), token(to), value);
};

export const nodeColor = (node: GraphViewNode, range: GraphEncodingRange | undefined, degree = 0): string => {
  const metric = range?.metric ?? 'kind';
  switch (metric) {
    case 'kind':
    case 'type':
      return node.isContradiction
        ? token('colors.cognitiveLens.contradiction.primary')
        : kindColor(node.kind ?? node.nodeType);
    case 'frequency': {
      const value = nodeMetric(node, 'frequency');
      return value === undefined ? unknownTruthColor() : truthColor(value);
    }
    case 'contradiction':
      return node.isContradiction
        ? token('colors.cognitiveLens.contradiction.primary')
        : kindColor(node.kind ?? node.nodeType);
    default:
      return sequentialColor(metric, nodeMetric(node, metric, degree));
  }
};

export const nodeSize = (node: GraphViewNode, range: GraphEncodingRange | undefined, degree = 0): number => {
  const metric = range?.metric ?? 'priority';
  const value = nodeMetric(node, metric, degree);
  const configured = range?.range
    ? range.range
    : range?.min !== undefined || range?.max !== undefined
      ? ([range.min, range.max] as const)
      : undefined;
  const min = configured?.[0] ?? Number(token('colors.priority.size-min'));
  const max = configured?.[1] ?? Number(token('colors.priority.size-max'));
  if (value === undefined) return (min + max) / 2;
  return min + (max - min) * clamp01(value);
};

export const nodeOpacity = (node: GraphViewNode, range: GraphEncodingRange | undefined): number => {
  const metric = range?.metric;
  if (!metric || metric === 'none') return 1;
  const value = nodeMetric(node, metric);
  if (value === undefined) return 0.55;
  const min = Number(token('colors.confidence.opacity-min')) || 0.3;
  const max = Number(token('colors.confidence.opacity-max')) || 1;
  return min + (max - min) * clamp01(value);
};

const EDGE_TYPE_COLOR: Readonly<Record<string, string>> = {
  derivation: 'colors.source.nal.primary',
  'derived-from': 'colors.source.nal.primary',
  contradicts: 'colors.cognitiveLens.contradiction.primary',
  contradiction: 'colors.cognitiveLens.contradiction.primary',
  supports: 'colors.cognitiveLens.belief.primary',
  contains: 'colors.surfaceKind.notebook.dim',
  parent: 'colors.surfaceKind.notebook.dim',
  child: 'colors.surfaceKind.notebook.dim',
};

const edgeType = (edge: GraphViewEdge): string =>
  edge.type ?? String(dataOf(edge)?.kind ?? 'edge');

export const edgeColor = (edge: GraphViewEdge, range: GraphEncodingRange | undefined): string => {
  const metric = range?.metric ?? 'type';
  const type = edgeType(edge);
  if (metric === 'type' || metric === 'kind') {
    return token(EDGE_TYPE_COLOR[type] ?? 'colors.semantic.border-bright');
  }
  if (metric === 'frequency') {
    const value = edgeMetric(edge, 'frequency');
    return value === undefined ? unknownTruthColor() : truthColor(value);
  }
  return sequentialColor(metric, edgeMetric(edge, metric));
};

const EDGE_TYPE_WIDTH: Readonly<Record<string, number>> = {
  derivation: 2.6,
  'derived-from': 2.6,
  contradicts: 2.4,
  contradiction: 2.4,
  supports: 2,
  contains: 1.2,
  parent: 1.2,
  child: 1.2,
};

export const edgeWidth = (edge: GraphViewEdge, range: GraphEncodingRange | undefined): number => {
  const metric = range?.metric ?? 'type';
  if (metric === 'type' || metric === 'kind') return EDGE_TYPE_WIDTH[edgeType(edge)] ?? 1.6;
  if (metric === 'none') return 1.5;
  const value = edgeMetric(edge, metric);
  if (value === undefined) return 1.6;
  const scale = metric === 'confidence' || metric === 'weight' ? clamp01(value) : Math.min(value, 4) / 4;
  return 1 + scale * 2.4;
};

export const edgeOpacity = (edge: GraphViewEdge, range: GraphEncodingRange | undefined): number => {
  const metric = range?.metric;
  if (!metric || metric === 'type' || metric === 'kind' || metric === 'none') return 0.9;
  const value = edgeMetric(edge, metric);
  return value === undefined ? 0.75 : 0.45 + 0.5 * clamp01(value);
};

export const edgeDegrees = (edges: readonly GraphViewEdge[]): Map<string, number> => {
  const degrees = new Map<string, number>();
  for (const edge of edges) {
    if (edge.visible === false) continue;
    degrees.set(edge.source, (degrees.get(edge.source) ?? 0) + 1);
    degrees.set(edge.target, (degrees.get(edge.target) ?? 0) + 1);
  }
  return degrees;
};

export const nodeVisual = (
  node: GraphViewNode,
  encoding: GraphEncodingSpec,
  degree = 0
): { color: string; size: number; opacity: number; shape: string } => ({
  color: nodeColor(node, encoding.color, degree),
  size: nodeSize(node, encoding.size, degree),
  opacity: nodeOpacity(node, encoding.opacity),
  shape: kindShape(node.kind ?? node.nodeType),
});

export const edgeVisual = (
  edge: GraphViewEdge,
  encoding: GraphEncodingSpec
): { color: string; width: number; opacity: number } => ({
  color: edgeColor(edge, encoding.edgeColor),
  width: edgeWidth(edge, encoding.edgeWidth),
  opacity: edgeOpacity(edge, encoding.edgeOpacity),
});

export const toColorNumber = (color: string): number => {
  const rgb = parseHex(color);
  return rgb ? (rgb[0] << 16) | (rgb[1] << 8) | rgb[2] : 0x9c9c9c;
};
