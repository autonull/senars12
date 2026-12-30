import { customElement } from 'lit/decorators.js';
import { eventBus } from '../core/index';
import {
  buildTraceGraph,
  dimTraceGraph,
  type TraceGraph,
  type TracePayload,
} from '../core/trace-graph';
import {
  getSpaceGraphViewport,
  registerViewportInstance,
  setActiveSpaceGraphViewport,
} from './active-viewport';
import { GraphSurfaceViewport } from './graph-surface';

const MAX_TRACE_OVERLAYS = 2;

export { getSpaceGraphViewport };

@customElement('spacegraph-viewport')
export class SpaceGraphViewport extends GraphSurfaceViewport {
  protected readonly dimension = '3d' as const;
  protected readonly apiNamespace = 'spacegraph' as const;
  private traceOverlays: TraceGraph[] = [];
  private traceGeneration = 0;
  #unregister?: () => void;

  protected override onRegistered(): void {
    this.#unregister = registerViewportInstance(this, this.viewId ?? 'default');
    if (!this.viewId) setActiveSpaceGraphViewport(this);
    eventBus.on('derivation:trace', this.traceDerivation);
  }

  protected override onUnregistered(): void {
    this.#unregister?.();
    this.#unregister = undefined;
    if (getSpaceGraphViewport() === this) setActiveSpaceGraphViewport(null);
    eventBus.off('derivation:trace', this.traceDerivation);
    this.traceOverlays = [];
  }

  protected override extraTestApi(): Record<string, unknown> {
    return {
      trace: (payload: TracePayload) => this.traceDerivation(payload),
      getTraceNodeIds: () =>
        [...(this.sg?.graph.nodes.keys() ?? [])].filter((id: string) =>
          id.startsWith('trace:')
        ),
      getTraceEdgeLabels: () =>
        [...(this.sg?.graph.edges.values() ?? [])]
          .filter((edge: any) => String(edge.id).startsWith('trace:'))
          .map((edge: any) => String(edge.data?.label ?? ''))
          .filter(Boolean),
      getTraceOverlayCount: () => this.traceOverlays.length,
    };
  }

  private async traceDerivation(payload: TracePayload): Promise<void> {
    if (!this.sg) {
      await new Promise<void>((resolve) => {
        const check = (): void => {
          if (this.sg) resolve();
          else setTimeout(check, 50);
        };
        check();
      });
    }
    this.userInteracted = true;
    const graph = buildTraceGraph(payload, this.traceGeneration++);
    this.traceOverlays = this.traceOverlays.map((overlay, index) =>
      this.updateTraceOverlay(dimTraceGraph(overlay, index + 1))
    );
    while (this.traceOverlays.length >= MAX_TRACE_OVERLAYS) {
      this.removeTraceOverlay(this.traceOverlays.shift()!);
    }
    this.traceOverlays.push(graph);
    this.applyTraceOverlay(graph);
    await this.animateTracePath(graph);
  }

  private updateTraceOverlay(graph: TraceGraph): TraceGraph {
    if (!this.sg) return graph;
    for (const node of graph.nodes) {
      this.sg.update({ nodes: [{ id: node.id, position: node.position, data: node.data }] });
    }
    for (const edge of graph.edges) {
      this.sg.update({ edges: [{ id: edge.id, data: edge.data }] });
    }
    return graph;
  }

  private applyTraceOverlay(graph: TraceGraph): void {
    if (!this.sg) return;
    for (const node of graph.nodes) {
      if (!this.sg.getNode(node.id)) this.sg.addNode(node);
    }
    for (const edge of graph.edges) {
      if (!this.sg.getEdge(edge.id)) this.sg.addEdge(edge);
    }
  }

  private removeTraceOverlay(graph: TraceGraph): void {
    if (!this.sg) return;
    for (const edge of graph.edges) this.sg.removeEdge(edge.id);
    for (const node of graph.nodes) this.sg.removeNode(node.id);
  }

  private async animateTracePath(graph: TraceGraph): Promise<void> {
    if (!this.sg) return;
    const positions = new Map(graph.nodes.map((node) => [node.id, node.position]));
    await new Promise((resolve) => setTimeout(resolve, 50));
    for (const nodeId of graph.path) {
      const position = positions.get(nodeId);
      if (!position || !this.sg) continue;
      const [x, y, z] = position;
      this.sg.setCamera([x, y + 300, z + 300], [x, y, z]);
      await new Promise((resolve) => setTimeout(resolve, 800));
    }
    this.sg.fitView(undefined, 0.5);
  }

  protected override applySync(): void {
    super.applySync();
    const sg = this.sg;
    if (!sg) return;
    for (const overlay of this.traceOverlays) {
      for (const node of overlay.nodes) {
        if (!sg.getNode(node.id)) sg.addNode(node);
      }
      for (const edge of overlay.edges) {
        if (!sg.getEdge(edge.id)) sg.addEdge(edge);
      }
    }
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'spacegraph-viewport': SpaceGraphViewport;
  }
}
