import {
  $activeLens,
  $capabilityFilter,
  $collapsedBlocks,
  $focus,
  $graphEdges,
  $graphFilter,
  $graphLayer,
  $graphNodes,
  $layoutScope,
  $selectedNodeId,
  $selectedNodeIds,
  $workspaceGraph,
  evaluateLens,
  projectWorkspaceGraph,
  workspaceGridAnchor,
  workspaceGridPositions,
} from '../core/index';
import { $cognitiveEvents, $knowledgeClaims } from '../core/store';
import { getGlobalViewScope, getViewScope, type ViewScope } from '../core/view-scope';
import {
  effectiveEncoding,
  type GraphViewDimension,
  type GraphViewEdge,
  type GraphViewNode,
  type GraphViewSpec,
} from '../core/graph-view-spec';
import {
  getGraphSource,
  resolveSourceId,
  type GraphDataset,
  type GraphDatasetEdge,
  type GraphDatasetNode,
  type GraphSourceContext,
} from '../core/graph-source';
import {
  applyGraphModifiers,
  type GraphModifierInstance,
} from '../core/graph-modifiers';
import type { GraphLayer } from '../core/graph-layer-defs';
import { focusRefId, MIND_FOCUS } from '../framework/coordinates';
import { layoutRegistry } from '../utils/layout-registry';
import { HTML_BODY_BUDGET } from '../utils/graph-scaling';

/** Optional view-model overrides for read-only counterfactual projections. */
export interface GraphViewOverrides {
  readonly source?: string;
  readonly lens?: string;
  readonly layer?: GraphLayer;
  readonly filter?: string | null;
  readonly ablateSource?: string;
  readonly omitModifier?: string;
}

const combineDatasets = (a: GraphDataset, b: GraphDataset): GraphDataset => {
  const nodeIds = new Set(a.nodes.map((node) => node.id));
  const nodes = [...a.nodes, ...b.nodes.filter((node) => !nodeIds.has(node.id))];
  const edgeIds = new Set(a.edges.map((edge) => edge.id));
  const edges = [...a.edges, ...b.edges.filter((edge) => !edgeIds.has(edge.id))];
  const visible = new Set(nodes.filter((node) => node.visible !== false).map((node) => node.id));
  return {
    nodes,
    edges: edges.map((edge) => ({
      ...edge,
      visible: edge.visible !== false && visible.has(edge.source) && visible.has(edge.target),
    })),
    metrics: [...new Set([...a.metrics, ...b.metrics])],
    provenance: [...new Set([...a.provenance, ...b.provenance])],
    layer: a.layer ?? b.layer,
    delta: a.delta ?? b.delta,
  };
};

const toViewNode = (node: GraphDatasetNode): GraphViewNode => ({
  id: node.id,
  label: node.label,
  term: node.term,
  nodeType: node.nodeType,
  kind: node.kind,
  role: node.role,
  status: node.status,
  workspace: node.workspace,
  folded: node.folded,
  parent: node.parent,
  visible: node.visible !== false,
  priority: node.priority,
  confidence: node.confidence,
  isContradiction: node.isContradiction,
  capabilities: node.capabilities,
  position: node.position,
  channels: node.channels,
  data: {
    ...(node.data ?? {}),
    ...(node.metrics ? { metrics: node.metrics } : {}),
  },
});

const toViewEdge = (edge: GraphDatasetEdge): GraphViewEdge => ({
  id: edge.id,
  source: edge.source,
  target: edge.target,
  type: edge.type,
  label: edge.label,
  workspace: edge.workspace,
  visible: edge.visible !== false,
  channels: edge.channels,
  data: edge.data,
});

const compactLabelBudget = (): boolean => {
  if (typeof window === 'undefined') return false;
  if (typeof window.matchMedia === 'function') {
    return window.matchMedia('(max-width: 520px)').matches;
  }
  return window.innerWidth > 0 && window.innerWidth <= 520;
};

export function buildGraphViewSpec(
  dimension: GraphViewDimension,
  id: string,
  scope?: ViewScope,
  overrides: GraphViewOverrides = {}
): GraphViewSpec {
  const view = scope ?? getGlobalViewScope();
  const lens = overrides.lens ?? scope?.lens.get() ?? $activeLens.get();
  const layer = (overrides.layer ?? scope?.layer.get() ?? $graphLayer.get()) as GraphLayer;
  const filter = overrides.filter !== undefined
    ? overrides.filter
    : scope?.filter.get() ?? $graphFilter.get();
  const capabilityFilter = $capabilityFilter.get();
  const delta = evaluateLens(lens);
  const engineNodes = $graphNodes.get();
  const engineEdges = $graphEdges.get();
  const workspace = projectWorkspaceGraph($workspaceGraph.get());
  const folded = $collapsedBlocks.get();
  const positions = workspaceGridPositions(
    $workspaceGraph.get(),
    workspaceGridAnchor(workspace.nodes.size)
  );
  const claims = $knowledgeClaims.get();
  const events = $cognitiveEvents.get();

  const selection = scope ? new Set(scope.selectedNodeIds.get()) : new Set<string>($selectedNodeIds.get());
  const primary = scope ? scope.selectedNodeId.get() : $selectedNodeId.get();
  if (primary) selection.add(primary);
  const focusId = focusRefId(scope ? scope.focus.get() ?? MIND_FOCUS : $focus.get()) ?? null;

  const ctx: GraphSourceContext = {
    get: {
      engineNodes: () => engineNodes as Map<string, unknown>,
      engineEdges: () => engineEdges as Map<string, unknown>,
      workspace: () => workspace as { nodes: Map<string, any>; edges: Map<string, any> },
      workspacePositions: () => positions,
      folded: () => folded,
      claims: () => claims,
      cognitiveEvents: () => events,
    },
    lens,
    layer,
    filter,
    capabilityFilter,
    selection: [...selection],
    focusId,
    selectedId: primary,
    delta,
  };

  const rawSource = overrides.source ?? view.source.get();
  const sourceId = resolveSourceId(rawSource, layer);
  const resolveDataset = (sid: string): GraphDataset => {
    if (overrides.ablateSource === sid) {
      return { nodes: [], edges: [], metrics: [], provenance: [] };
    }
    const descriptor = getGraphSource(sid) ?? getGraphSource('reasoning:all');
    return descriptor
      ? descriptor.resolve(ctx)
      : { nodes: [], edges: [], metrics: [], provenance: [] };
  };
  let dataset: GraphDataset;
  if (rawSource === 'auto' && layer === 'both') {
    dataset = combineDatasets(resolveDataset('reasoning:all'), resolveDataset('workspace:blocks'));
  } else {
    dataset = resolveDataset(sourceId);
  }

  // Legacy lens/layer/filter continue through the same modifier pipeline so
  // existing URLs and presets never fork into a second path.
  const implicit: GraphModifierInstance[] = [{ id: 'lens' }, { id: 'filter' }];
  if (rawSource === 'auto' && layer !== 'both') implicit.splice(1, 0, { id: 'layer', params: { layer } });
  const modifiers = [...implicit, ...view.modifiers.get()].filter(
    (modifier) => modifier.id !== overrides.omitModifier
  );
  dataset = applyGraphModifiers(dataset, modifiers, ctx);

  const nodes = dataset.nodes.map(toViewNode);
  const edges = dataset.edges.map(toViewEdge);
  const visualization = view.visualization.get();

  return {
    id,
    dimension,
    nodes,
    edges,
    lens,
    layer,
    filter: filter ?? 'all',
    capabilityFilter,
    visualization,
    source: sourceId,
    encoding: effectiveEncoding(visualization, view.encoding.get()),
    metrics: dataset.metrics,
    selection: [...selection],
    focusId,
    layout: scope ? scope.layout.get() : layoutRegistry.getForScope($layoutScope.get()),
    labels: {
      maxChars: compactLabelBudget() ? 18 : 30,
      htmlBudget: HTML_BODY_BUDGET,
      showLabels: true,
    },
    chrome: {
      minimap: true,
      turnMap: true,
      popovers: true,
      contextMenu: true,
      legend: true,
      toolbar: true,
    },
    interaction: { keyboard: true, touch: true, accessibleFallback: true },
    delta,
  };
}
