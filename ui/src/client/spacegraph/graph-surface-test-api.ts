import type { GraphViewSpec } from '../core/graph-view-spec';
import {
  $graphEdges,
  $graphNodes,
  $viewport,
  mountTestApi,
  setWorkspaceSelection,
} from '../core/index';
import type { ViewScope } from '../core/view-scope';
import type { SpaceGraphViewAdapter } from './graph-view-adapter';

export interface GraphTestApiDeps {
  readonly namespace: 'graph' | 'spacegraph';
  readonly getAdapter: () => SpaceGraphViewAdapter | null;
  readonly getSg: () => SpaceGraphViewAdapter['instance'];
  readonly getSpec: () => GraphViewSpec | null;
  readonly getScope: () => ViewScope | undefined;
  readonly selectNode: (id: string, shiftKey: boolean) => void;
  readonly selectEdge: (key: string, source: string, target: string) => void;
  readonly setLayout: (name: string, options: { fit?: boolean }) => void;
  readonly extra: () => Record<string, unknown>;
}

export function mountGraphTestApi(deps: GraphTestApiDeps): void {
  mountTestApi(deps.namespace, {
    getNodeCount: () => deps.getSg()?.nodeCount ?? 0,
    getEdgeCount: () => deps.getSg()?.edgeCount ?? 0,
    getNodeData: (id: string) => deps.getSg()?.getNode(id)?.data ?? null,
    getNodePosition: (id: string) => {
      const node = deps.getSg()?.getNode(id) as unknown as
        | { position?: unknown; object?: { position?: unknown } }
        | undefined;
      return node?.object?.position ?? node?.position ?? null;
    },
    getEdgeData: (source: string, target: string) =>
      $graphEdges.get().get(`${source}->${target}`) ?? null,
    getAllNodeIds: () => {
      const engineIds = new Set($graphNodes.get().keys());
      const all = [...(deps.getSg()?.graph.nodes.values() ?? [])].map((node: any) =>
        String(node?.id ?? '')
      );
      return [...all.filter((id) => engineIds.has(id)), ...all.filter((id) => !engineIds.has(id))];
    },
    getAllEdgeIds: () => {
      const engineIds = new Set($graphEdges.get().keys());
      const all = [...(deps.getSg()?.graph.edges.values() ?? [])].map((edge: any) =>
        String(edge?.id ?? '')
      );
      return [...all.filter((id) => engineIds.has(id)), ...all.filter((id) => !engineIds.has(id))];
    },
    getAllEdges: () => {
      const engineIds = new Set($graphEdges.get().keys());
      const all = [...(deps.getSg()?.graph.edges.values() ?? [])].map((edge: any) => ({
        id: String(edge?.id ?? ''),
        source: String(edge?.source?.id ?? edge?.source ?? ''),
        target: String(edge?.target?.id ?? edge?.target ?? ''),
      }));
      return [
        ...all.filter((edge) => engineIds.has(edge.id)),
        ...all.filter((edge) => !engineIds.has(edge.id)),
      ];
    },
    clickNode: (id: string) => deps.selectNode(id, false),
    selectBlock: (id: string) => setWorkspaceSelection([id]),
    clickEdge: (source: string, target: string) =>
      deps.selectEdge(`${source}->${target}`, source, target),
    focusNode: (id: string) => deps.getAdapter()?.focus(id),
    setGraphData: (nodes: Map<string, any>, edges: Map<string, any>) => {
      $graphNodes.set(nodes);
      $graphEdges.set(edges);
    },
    setLayout: (name: string, opts: { fit?: boolean } = {}) => {
      deps.setLayout(name, { fit: opts.fit ?? true });
    },
    getViewport: () => {
      const vp = deps.getAdapter()?.getViewport() ?? { x: 0, y: 0, zoom: 1 };
      return { zoom: vp.zoom, pan: { x: vp.x, y: vp.y }, x: vp.x, y: vp.y };
    },
    getHtmlBodyBudget: () => {
      const labels = deps.getSpec()?.nodes.filter((n) => n.workspace && n.visible !== false) ?? [];
      return { mounted: labels.length, hidden: 0 };
    },
    setZoom: (level: number) => {
      deps.getSg()?.setZoom(level);
      const scope = deps.getScope();
      if (scope) {
        const cur = scope.viewport.get();
        scope.viewport.set({ ...cur, zoom: level });
      } else {
        const cur = $viewport.get();
        $viewport.set({ ...cur, zoom: level });
      }
    },
    getRenderedNodeSizes: () =>
      [...(deps.getSg()?.graph.nodes.values() ?? [])]
        .filter((node: any) => node?.data?.workspace !== true)
        .map((node: any) => ({ id: String(node.id), size: 56 })),
    ...deps.extra(),
  });
}
