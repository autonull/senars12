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
  layerVisible,
  projectWorkspaceGraph,
  workspaceGridAnchor,
  workspaceGridPositions,
} from '../core/index';
import { getViewScope, type ViewScope } from '../core/view-scope';
import type { GraphViewDimension, GraphViewEdge, GraphViewNode, GraphViewSpec } from '../core/graph-view-spec';
import { focusRefId } from '../framework/coordinates';
import { layoutRegistry } from '../utils/layout-registry';
import { HTML_BODY_BUDGET } from '../utils/graph-scaling';

const edgeKeyOf = (ed: Record<string, unknown>): string => `${String(ed.source)}->${String(ed.target)}`;

const foldedHidden = (
  workspace: ReturnType<typeof projectWorkspaceGraph>,
  folded: ReadonlySet<string>
): Set<string> => {
  const hidden = new Set<string>();
  const parents = new Map<string, string | undefined>();
  for (const node of workspace.nodes.values()) parents.set(node.id, node.parent);
  for (const node of workspace.nodes.values()) {
    let parent = node.parent;
    while (parent) {
      if (folded.has(parent)) {
        hidden.add(node.id);
        break;
      }
      parent = parents.get(parent);
    }
  }
  return hidden;
};

export function buildGraphViewSpec(
  dimension: GraphViewDimension,
  id: string,
  scope?: ViewScope
): GraphViewSpec {
  const layer = scope?.layer.get() ?? $graphLayer.get();
  const filter = scope?.filter.get() ?? $graphFilter.get();
  const capabilityFilter = $capabilityFilter.get();
  const delta = evaluateLens(scope?.lens.get());
  const engineNodes = $graphNodes.get();
  const engineEdges = $graphEdges.get();
  const workspace = projectWorkspaceGraph($workspaceGraph.get());
  const folded = $collapsedBlocks.get();
  const hiddenWorkspace = foldedHidden(workspace, folded);
  const workspacePositions = workspaceGridPositions(
    $workspaceGraph.get(),
    workspaceGridAnchor(workspace.nodes.size)
  );

  const nodes: GraphViewNode[] = [];
  const visibleIds = new Set<string>();

  for (const [nodeId, nd] of engineNodes) {
    const data = nd as unknown as Record<string, unknown>;
    const showConcepts = layerVisible(false, layer);
    const matchesFilter =
      filter === 'contradiction'
        ? nd.isContradiction === true
        : capabilityFilter !== 'all'
          ? (nd.capabilities ?? []).includes(capabilityFilter)
          : true;
    const visible = showConcepts && matchesFilter;
    if (visible) visibleIds.add(nodeId);
    const layout = data.layout as { x?: number; y?: number; z?: number } | undefined;
    const position: [number, number, number] | undefined =
      layout && (layout.x !== undefined || layout.y !== undefined)
        ? [Number(layout.x ?? 0), Number(layout.y ?? 0), Number(layout.z ?? 0)]
        : undefined;
    nodes.push({
      id: nodeId,
      label: typeof nd.label === 'string' ? nd.label : (nd.term ?? nodeId),
      term: nd.term,
      nodeType: nd.nodeType,
      kind: typeof data.kind === 'string' ? data.kind : undefined,
      visible,
      priority: nd.priority,
      confidence: nd.confidence,
      isContradiction: nd.isContradiction,
      capabilities: nd.capabilities,
      position,
      channels: delta.get(nodeId),
      data,
    });
  }

  const showWorkspace = layerVisible(true, layer);
  // Conversation layer = the derivation network: claims as native, labeled
  // graph nodes linked by their `derived-from` links (no pinned HTML cards,
  // which do not scale with camera zoom). Other workspace blocks (turns,
  // derivations, paragraphs) stay in the document/inspector, not the map.
  const claimsAsGraph = layer === 'conversation';
  for (const [nodeId, nd] of workspace.nodes) {
    if (claimsAsGraph && nd.kind !== 'claim') continue;
    const position = workspacePositions.get(nodeId);
    const visible = showWorkspace && !hiddenWorkspace.has(nodeId);
    if (visible) visibleIds.add(nodeId);
    nodes.push({
      id: nodeId,
      label: nd.label,
      term: nd.term,
      nodeType: nd.nodeType,
      kind: nd.kind,
      role: nd.role,
      status: nd.status,
      workspace: !claimsAsGraph,
      folded: folded.has(nodeId),
      parent: nd.parent,
      visible,
      priority: 0.5,
      confidence: 1,
      isContradiction: false,
      position:
        claimsAsGraph || !position ? undefined : [position.x, position.y, 0],
      channels: delta.get(nodeId),
      data: { ...nd, folded: folded.has(nodeId), graphNode: claimsAsGraph },
    });
  }

  const edges: GraphViewEdge[] = [];
  for (const [key, ed] of engineEdges) {
    const data = ed as unknown as Record<string, unknown>;
    const source = String(ed.source ?? '');
    const target = String(ed.target ?? '');
    const visible = visibleIds.has(source) && visibleIds.has(target);
    edges.push({
      id: edgeKeyOf({ source, target }) || key,
      source,
      target,
      type: ed.type,
      label: typeof data.label === 'string' ? data.label : undefined,
      visible,
      channels: delta.get(key) ?? delta.get(edgeKeyOf({ source, target })),
      data,
    });
  }

  for (const [edgeId, ed] of workspace.edges) {
    if (claimsAsGraph && (!ed.source.startsWith('claim:') || !ed.target.startsWith('claim:'))) continue;
    const visible = visibleIds.has(ed.source) && visibleIds.has(ed.target);
    edges.push({
      id: edgeId,
      source: ed.source,
      target: ed.target,
      type: ed.type,
      label: ed.label,
      workspace: !claimsAsGraph,
      visible,
      channels: delta.get(edgeId),
      data: { ...ed, workspace: !claimsAsGraph },
    });
  }

  const selection = scope ? new Set(scope.selectedNodeIds.get()) : new Set<string>($selectedNodeIds.get());
  const primary = scope ? scope.selectedNodeId.get() : $selectedNodeId.get();
  if (primary) selection.add(primary);

  return {
    id,
    dimension,
    nodes,
    edges,
    lens: scope?.lens.get() ?? $activeLens.get(),
    layer,
    filter: filter ?? 'all',
    capabilityFilter,
    selection: [...selection],
    focusId: focusRefId($focus.get()) ?? null,
    layout: scope ? scope.layout.get() : layoutRegistry.getForScope($layoutScope.get()),
    labels: {
      maxChars: 30,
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
