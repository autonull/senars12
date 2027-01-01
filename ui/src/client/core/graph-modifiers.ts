/**
 * Graph modifiers (TODO36 §5.2): stackable, ordered transforms over a
 * GraphDataset. Each modifier is data + a pure apply; the view scope stores
 * `{ id, params }` instances in explicit order and the Graph settings surface
 * edits the same list.
 */
import { layerVisible, type GraphLayer } from './graph-layer-defs';
import type { GraphDataset, GraphDatasetEdge, GraphDatasetNode, GraphSourceContext } from './graph-source';

export interface GraphModifierInstance {
  readonly id: string;
  readonly params?: Readonly<Record<string, unknown>>;
}

export interface GraphModifierDescriptor {
  readonly id: string;
  readonly label: string;
  readonly group: 'facet' | 'filter' | 'neighborhood' | 'focus';
  readonly description?: string;
  apply(
    dataset: GraphDataset,
    params: Readonly<Record<string, unknown>>,
    ctx: GraphSourceContext
  ): GraphDataset;
}

const rebuildEdges = (
  nodes: readonly GraphDatasetNode[],
  edges: readonly GraphDatasetEdge[]
): GraphDatasetEdge[] => {
  const visible = new Set(nodes.filter((node) => node.visible !== false).map((node) => node.id));
  return edges.map((edge) => ({
    ...edge,
    visible: edge.visible !== false && visible.has(edge.source) && visible.has(edge.target),
  }));
};

const withDataset = (
  dataset: GraphDataset,
  nodes: readonly GraphDatasetNode[],
  edges: readonly GraphDatasetEdge[] = dataset.edges
): GraphDataset => ({
  ...dataset,
  nodes,
  edges: rebuildEdges(nodes, edges),
});

const LensModifier: GraphModifierDescriptor = {
  id: 'lens',
  label: 'Epistemic lens',
  group: 'facet',
  description: 'Applies the active lens modulation to node/edge channels.',
  apply: (dataset, _params, ctx) => {
    if (!ctx.delta) return dataset;
    const delta = ctx.delta;
    return withDataset(
      dataset,
      dataset.nodes.map((node) => ({
        ...node,
        channels: delta.get(node.id) ?? node.channels,
      })),
      dataset.edges.map((edge) => ({
        ...edge,
        channels: delta.get(edge.id) ?? edge.channels,
      }))
    );
  },
};

const LayerModifier: GraphModifierDescriptor = {
  id: 'layer',
  label: 'Layer',
  group: 'facet',
  description: 'Restricts concepts / conversation blocks by the layer selector.',
  apply(dataset, params, ctx) {
    const layer = (String(params.layer ?? ctx.layer ?? dataset.layer ?? 'both')) as GraphLayer;
    const nodes = dataset.nodes.map((node) => ({
      ...node,
      visible:
        node.visible !== false &&
        (node.data?.graphNode === true
          ? layerVisible(true, layer)
          : node.workspace
            ? layerVisible(true, layer)
            : layerVisible(false, layer)),
    }));
    return withDataset(dataset, nodes);
  },
};

const FilterModifier: GraphModifierDescriptor = {
  id: 'filter',
  label: 'Filter',
  group: 'filter',
  description: 'Contradiction or capability filter.',
  apply(dataset, _params, ctx) {
    if (!ctx.filter && ctx.capabilityFilter === 'all') return dataset;
    const nodes = dataset.nodes.map((node) => {
      const matches =
        ctx.filter === 'contradiction'
          ? node.isContradiction === true
          : ctx.capabilityFilter !== 'all'
            ? (node.capabilities ?? []).includes(ctx.capabilityFilter)
            : true;
      return { ...node, visible: node.visible !== false && matches };
    });
    return withDataset(dataset, nodes);
  },
};

const ConfidenceModifier: GraphModifierDescriptor = {
  id: 'confidence',
  label: 'Confidence threshold',
  group: 'filter',
  description: 'Hides nodes below the confidence threshold; unknown stays unknown.',
  apply(dataset, params) {
    const threshold = Number(params.threshold ?? 0);
    if (!Number.isFinite(threshold) || threshold <= 0) return dataset;
    const nodes = dataset.nodes.map((node) => {
      const confidence = node.confidence;
      if (confidence === undefined) return node; // unknown is not below threshold
      return { ...node, visible: node.visible !== false && confidence >= threshold };
    });
    return withDataset(dataset, nodes);
  },
};

const ContradictionNeighborhoodModifier: GraphModifierDescriptor = {
  id: 'contradiction-neighborhood',
  label: 'Contradiction neighborhood',
  group: 'neighborhood',
  description: 'Keeps contradictions and their immediate neighbors.',
  apply(dataset, _params, ctx) {
    const seeds = new Set(
      dataset.nodes
        .filter((node) => node.isContradiction || node.id === ctx.selectedId || node.id === ctx.focusId)
        .map((node) => node.id)
    );
    const keep = new Set(seeds);
    for (const edge of dataset.edges) {
      if (seeds.has(edge.source)) keep.add(edge.target);
      if (seeds.has(edge.target)) keep.add(edge.source);
    }
    return withDataset(
      dataset,
      dataset.nodes.map((node) => ({
        ...node,
        visible: node.visible !== false && keep.has(node.id),
      }))
    );
  },
};

const FoldModifier: GraphModifierDescriptor = {
  id: 'fold',
  label: 'Fold sections',
  group: 'focus',
  description: 'Hides descendants of folded sections.',
  apply(dataset, _params, ctx) {
    const folded = ctx.get.folded();
    if (folded.size === 0) return dataset;
    const parents = new Map<string, string | undefined>();
    for (const node of dataset.nodes) parents.set(node.id, node.parent);
    const hidden = new Set<string>();
    for (const node of dataset.nodes) {
      let parent = node.parent;
      while (parent) {
        if (folded.has(parent)) {
          hidden.add(node.id);
          break;
        }
        parent = parents.get(parent);
      }
    }
    return withDataset(
      dataset,
      dataset.nodes.map((node) => ({
        ...node,
        visible: node.visible !== false && !hidden.has(node.id),
      }))
    );
  },
};

const EgoModifier: GraphModifierDescriptor = {
  id: 'ego',
  label: 'Focus neighborhood',
  group: 'neighborhood',
  description: 'Keeps the focused node and its neighborhood within depth.',
  apply(dataset, params, ctx) {
    const root = ctx.focusId ?? ctx.selectedId ?? ctx.selection[0];
    if (!root) return dataset;
    const depth = Number.isFinite(Number(params.depth)) ? Number(params.depth) : 1;
    const adjacency = new Map<string, Set<string>>();
    for (const edge of dataset.edges) {
      if (!adjacency.has(edge.source)) adjacency.set(edge.source, new Set());
      if (!adjacency.has(edge.target)) adjacency.set(edge.target, new Set());
      adjacency.get(edge.source)!.add(edge.target);
      adjacency.get(edge.target)!.add(edge.source);
    }
    const keep = new Set<string>([root]);
    let frontier = [root];
    for (let level = 0; level < depth; level++) {
      const next: string[] = [];
      for (const id of frontier) {
        for (const neighbor of adjacency.get(id) ?? []) {
          if (keep.has(neighbor)) continue;
          keep.add(neighbor);
          next.push(neighbor);
        }
      }
      frontier = next;
    }
    return withDataset(
      dataset,
      dataset.nodes.map((node) => ({
        ...node,
        visible: node.visible !== false && keep.has(node.id),
      }))
    );
  },
};

export const BUILTIN_GRAPH_MODIFIERS: readonly GraphModifierDescriptor[] = [
  LensModifier,
  LayerModifier,
  FilterModifier,
  ConfidenceModifier,
  ContradictionNeighborhoodModifier,
  FoldModifier,
  EgoModifier,
];

const modifiers = new Map<string, GraphModifierDescriptor>(
  BUILTIN_GRAPH_MODIFIERS.map((modifier) => [modifier.id, modifier])
);

export const registerGraphModifier = (modifier: GraphModifierDescriptor): GraphModifierDescriptor => {
  modifiers.set(modifier.id, modifier);
  return modifier;
};

export const getGraphModifier = (id: string): GraphModifierDescriptor | undefined =>
  modifiers.get(id);
export const listGraphModifiers = (): readonly GraphModifierDescriptor[] => [
  ...modifiers.values(),
];

/** Apply ordered modifier instances over a dataset. Unknown ids are skipped (no dead controls). */
export function applyGraphModifiers(
  dataset: GraphDataset,
  instances: readonly GraphModifierInstance[],
  ctx: GraphSourceContext
): GraphDataset {
  let current = dataset;
  for (const instance of instances) {
    const modifier = modifiers.get(instance.id);
    if (!modifier) continue;
    current = modifier.apply(current, instance.params ?? {}, ctx);
  }
  return current;
}
