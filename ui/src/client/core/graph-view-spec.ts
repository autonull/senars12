import type { ChannelValue, Delta } from '../modulation/types';

export type GraphViewDimension = '2d' | '3d';

export interface GraphViewNode {
  readonly id: string;
  readonly label: string;
  readonly term?: string;
  readonly nodeType?: string;
  readonly kind?: string;
  readonly role?: string;
  readonly status?: string;
  readonly workspace?: boolean;
  readonly folded?: boolean;
  readonly parent?: string;
  readonly visible?: boolean;
  readonly priority?: number;
  readonly confidence?: number;
  readonly isContradiction?: boolean;
  readonly capabilities?: readonly string[];
  readonly position?: readonly [number, number, number];
  readonly html?: string;
  readonly style?: Readonly<Record<string, string>>;
  readonly channels?: Readonly<Partial<Record<string, ChannelValue>>>;
  readonly data?: Readonly<Record<string, unknown>>;
}

export interface GraphViewEdge {
  readonly id: string;
  readonly source: string;
  readonly target: string;
  readonly type?: string;
  readonly label?: string;
  readonly workspace?: boolean;
  readonly visible?: boolean;
  readonly channels?: Readonly<Partial<Record<string, ChannelValue>>>;
  readonly data?: Readonly<Record<string, unknown>>;
}

export interface GraphViewLabels {
  readonly maxChars: number;
  readonly htmlBudget: number;
  readonly showLabels: boolean;
}

export interface GraphViewChrome {
  readonly minimap: boolean;
  readonly turnMap: boolean;
  readonly popovers: boolean;
  readonly contextMenu: boolean;
  readonly legend: boolean;
  readonly toolbar: boolean;
}

export interface GraphViewInteraction {
  readonly keyboard: boolean;
  readonly touch: boolean;
  readonly accessibleFallback: boolean;
}

export interface GraphEncodingRange {
  readonly field?: string;
  readonly metric?: string;
  readonly min?: number;
  readonly max?: number;
  readonly range?: readonly [number, number];
  readonly scale?: 'sequential' | 'truth' | 'categorical';
}

export interface GraphEncodingSpec {
  readonly size?: GraphEncodingRange;
  readonly color?: GraphEncodingRange;
  readonly opacity?: GraphEncodingRange;
  readonly label?: GraphEncodingRange;
  readonly edgeWidth?: GraphEncodingRange;
  readonly edgeColor?: GraphEncodingRange;
  readonly edgeOpacity?: GraphEncodingRange;
}

export interface GraphViewSpec {
  readonly id: string;
  readonly dimension: GraphViewDimension;
  readonly nodes: readonly GraphViewNode[];
  readonly edges: readonly GraphViewEdge[];
  readonly lens: string;
  readonly layer: string;
  readonly filter: string;
  readonly capabilityFilter: string;
  readonly visualization: string;
  readonly source: string;
  readonly encoding: GraphEncodingSpec;
  readonly metrics: readonly string[];
  readonly selection: readonly string[];
  readonly focusId?: string | null;
  readonly layout: string;
  readonly labels: GraphViewLabels;
  readonly chrome: GraphViewChrome;
  readonly interaction: GraphViewInteraction;
  readonly delta?: Delta;
}

export interface GraphViewCapabilities {
  readonly dimension: GraphViewDimension;
  readonly labels: boolean;
  readonly htmlOverlays: boolean;
  readonly minimap: boolean;
  readonly turnMap: boolean;
  readonly layouts: boolean;
  readonly keyboard: boolean;
  readonly touch: boolean;
  readonly accessibleFallback: boolean;
}

export interface GraphViewMinimapNode {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly width?: number;
  readonly height?: number;
  readonly dom?: boolean;
  readonly selected?: boolean;
  readonly contradiction?: boolean;
  readonly confidence?: number;
  readonly priority?: number;
  readonly recency?: number;
}

export interface GraphViewMinimapSnapshot {
  readonly nodes: GraphViewMinimapNode[];
  readonly edges: { readonly source: string; readonly target: string }[];
  readonly center: { readonly x: number; readonly y: number };
  readonly extent: { readonly width: number; readonly height: number };
}

export interface GraphViewScreenNode {
  readonly id: string;
  readonly label: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly selected?: boolean;
  readonly contradiction?: boolean;
}

export interface GraphViewAccessibleItem {
  readonly id: string;
  readonly label: string;
  readonly kind?: string;
  readonly status?: string;
}

export interface GraphViewAccessibleEdge {
  readonly id: string;
  readonly source: string;
  readonly target: string;
  readonly label: string;
}

export interface GraphViewAccessibility {
  readonly label: string;
  readonly edgeLabel: string;
  readonly items: readonly GraphViewAccessibleItem[];
  readonly edges: readonly GraphViewAccessibleEdge[];
  readonly selected: readonly string[];
}

export type GraphViewEvent =
  | { readonly type: 'node-click'; readonly id: string; readonly shiftKey?: boolean }
  | { readonly type: 'edge-click'; readonly id: string; readonly source: string; readonly target: string }
  | { readonly type: 'background-click' }
  | { readonly type: 'node-dblclick'; readonly id: string }
  | { readonly type: 'edge-dblclick'; readonly id: string; readonly source: string; readonly target: string }
  | {
      readonly type: 'node-contextmenu';
      readonly id: string;
      readonly x: number;
      readonly y: number;
    }
  | {
      readonly type: 'edge-contextmenu';
      readonly id: string;
      readonly source: string;
      readonly target: string;
      readonly x: number;
      readonly y: number;
    }
  | {
      readonly type: 'node-hover';
      readonly id: string;
      readonly entered: boolean;
      readonly x?: number;
      readonly y?: number;
    }
  | {
      readonly type: 'edge-hover';
      readonly id: string;
      readonly source: string;
      readonly target: string;
      readonly entered: boolean;
      readonly x?: number;
      readonly y?: number;
    };

export type GraphViewEventListener = (event: GraphViewEvent) => void;

export interface GraphViewViewport {
  readonly x: number;
  readonly y: number;
  readonly zoom: number;
}

export interface GraphViewAdapter {
  readonly capabilities: GraphViewCapabilities;
  mount(host: HTMLElement): Promise<void>;
  update(spec: GraphViewSpec): void;
  applyChannels(delta: Delta): void;
  subscribe(listener: GraphViewEventListener): () => void;
  focus(id: string | null): void;
  centerOn(id: string | null): void;
  fit(policy: string): void;
  runLayout(layoutId: string, options?: Record<string, unknown>): void;
  getViewport(): GraphViewViewport;
  setViewport(viewport: GraphViewViewport): void;
  minimapSnapshot(): GraphViewMinimapSnapshot;
  screenNodes(): readonly GraphViewScreenNode[];
  accessibility(): GraphViewAccessibility;
  suspend(): void;
  resume(): void;
  dispose(): void;
}

/**
 * One visualization strategy descriptor (TODO36 §5.3). Network uses the
 * SpaceGraphJS adapter; flat representations (treemap/bubble) share the same
 * spec/events/selection/focus/activation contract through their own adapters.
 */
export interface GraphVisualizationDescriptor {
  readonly id: string;
  readonly label: string;
  readonly dimension: GraphViewDimension | 'any';
  readonly capabilities: readonly string[];
  readonly defaultEncodings?: GraphEncodingSpec;
  readonly createAdapter: (dimension: GraphViewDimension) => GraphViewAdapter;
}

const visualizations = new Map<string, GraphVisualizationDescriptor>();

export const registerGraphVisualization = (
  descriptor: GraphVisualizationDescriptor
): GraphVisualizationDescriptor => {
  visualizations.set(descriptor.id, descriptor);
  return descriptor;
};

export const getGraphVisualization = (id: string): GraphVisualizationDescriptor | undefined =>
  visualizations.get(id);
export const listGraphVisualizations = (): readonly GraphVisualizationDescriptor[] => [
  ...visualizations.values(),
];

const mergeRange = (
  base: GraphEncodingRange | undefined,
  override: GraphEncodingRange | undefined
): GraphEncodingRange | undefined => (base || override ? { ...base, ...override } : undefined);

/** Effective encodings: visualization defaults overlaid by the user's per-view overrides. */
export const effectiveEncoding = (
  visualization: string,
  encoding: GraphEncodingSpec = {}
): GraphEncodingSpec => {
  const defaults = visualizations.get(visualization)?.defaultEncodings ?? {};
  return {
    size: mergeRange(defaults.size, encoding.size),
    color: mergeRange(defaults.color, encoding.color),
    opacity: mergeRange(defaults.opacity, encoding.opacity),
    label: mergeRange(defaults.label, encoding.label),
    edgeWidth: mergeRange(defaults.edgeWidth, encoding.edgeWidth),
    edgeColor: mergeRange(defaults.edgeColor, encoding.edgeColor),
    edgeOpacity: mergeRange(defaults.edgeOpacity, encoding.edgeOpacity),
  };
};
