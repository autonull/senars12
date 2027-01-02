import { $cognitiveMetrics } from '../core/index';
import { $agentBudget, $agentRuns, $telemetry } from '../core/store';
import { telemetryOverlay } from './adapter-3d';
import type { SpaceGraphViewAdapter } from './graph-view-adapter';

export type TelemetryGraph = NonNullable<SpaceGraphViewAdapter['instance']>;

export function clearTelemetryOverlay(sg: TelemetryGraph | null, nodes: Set<string>): void {
  if (!sg) return;
  for (const id of nodes) {
    sg.removeNode(id);
    sg.removeEdge(id);
  }
  for (const id of [...(sg.graph.nodes.keys() as Iterable<string>)]) {
    if (id.startsWith('telemetry:')) sg.removeNode(id);
  }
  for (const id of [...(sg.graph.edges.keys() as Iterable<string>)]) {
    if (id.startsWith('telemetry:')) sg.removeEdge(id);
  }
  nodes.clear();
}

export function syncTelemetryOverlay(sg: TelemetryGraph | null, nodes: Set<string>): string | null {
  if (!sg) return null;
  clearTelemetryOverlay(sg, nodes);
  const metrics = $cognitiveMetrics.get();
  const budget = $agentBudget.get();
  const overlay = telemetryOverlay({
    derivationRate: metrics?.derivationsPerSec ?? 0,
    budgetPressure: budget?.budget.pressure ?? 0,
    attentionFlow: $telemetry.get().reasoning_hz.at(-1) ?? 0,
    runActive: $agentRuns.get().some((run) => run.status === 'running'),
  });
  for (const node of overlay.nodes) {
    sg.addNode(node as any);
    nodes.add(node.id);
  }
  for (const edge of overlay.edges) {
    sg.addEdge(edge as any);
    nodes.add(edge.id);
  }
  return overlay.unsupported.length
    ? `Unsupported channels: ${overlay.unsupported.join(', ')}`
    : null;
}
