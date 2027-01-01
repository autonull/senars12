/**
 * The one source for graph layouts and the one relayout heuristic. A layout is
 * declared once as a SpaceGraphJS layout name (or deterministic positions), so
 * the 2D and 3D adapters stay in step instead of each hardcoding a different
 * arrangement.
 */

import type { Lens } from '@senars/core';
import {
  $activeLens,
  $conversationLayout,
  $lensLayout,
  $workspaceGraph,
  CONVERSATION_LAYOUT_CATALOG,
  CONVERSATION_LAYOUT_IDS,
  conversationPositions,
  REASONING_LAYOUT_CATALOG,
  REASONING_LAYOUT_IDS,
  type ReasoningLayoutId,
  reasoningPositions,
} from '../core/index';
import type { ConversationLayoutId } from '../core/conversation-layout';
import { type LayoutScope, registerLayoutId } from '../core/layout-ids';
import type { WorkspaceGraph } from '../core/workspace-graph';
import { lensMeta } from './lens-catalog';

export type { LayoutScope };

export interface LayoutDefinition {
  id: string;
  label: string;
  /** Lenses this layout is recommended for (empty = any). Defaults to `concept`. */
  recommendedFor?: Lens[];
  /** The substrate a layout arranges; conversation layouts are workspace-only. */
  scope?: LayoutScope;
  /** Whether workspace blocks are grid-placed rather than laid out. */
  glyphsOnly?: boolean;
  /** SpaceGraph (3D) plugin name; null uses deterministic positions or keeps positions. */
  surface: string | null;
  /** Extra SpaceGraph layout options merged under the call-site options. */
  surfaceOpts?: Record<string, unknown>;
  /** Deterministic positions, used when the layout has no SpaceGraph plugin. */
  positions?: (workspaceGraph: WorkspaceGraph) => Map<string, { x: number; y: number }>;
}

/** The subset of SpaceGraph the registry drives. */
export interface SurfaceApi {
  layout(name: string, opts?: Record<string, unknown>): void | Promise<void>;
  setPositions?(positions: Record<string, [number, number, number]>): unknown;
}

const RELAYOUT_RATIO = 0.2;
const RELAYOUT_MIN_NODES = 5;

class LayoutRegistryImpl {
  private layouts = new Map<string, LayoutDefinition>();

  register(def: LayoutDefinition): void {
    this.layouts.set(def.id, def);
    registerLayoutId(def.id);
  }

  get(id: string): LayoutDefinition | undefined {
    return this.layouts.get(id);
  }

  getAll(): LayoutDefinition[] {
    return [...this.layouts.values()];
  }

  /** Layouts of one substrate (defaults to `concept` when unspecified). */
  layoutsFor(scope: LayoutScope): LayoutDefinition[] {
    return this.getAll().filter((layout) => (layout.scope ?? 'concept') === scope);
  }

  getForLens(lens: Lens): string {
    const saved = $lensLayout.get()[lens];
    if (saved && this.layouts.has(saved)) return saved;
    return lensMeta(lens)?.defaultLayout ?? 'cose';
  }

  /** The active layout for a scope: conversation keeps its own slot, concept stays per-lens (§2.6). */
  getForScope(scope: LayoutScope): string {
    const lens = $activeLens.get();
    const saved = scope === 'conversation' ? $conversationLayout.get() : $lensLayout.get()[lens];
    const def = saved ? this.layouts.get(saved) : undefined;
    if (def && (def.scope ?? 'concept') === scope) return saved as string;
    return scope === 'conversation'
      ? (CONVERSATION_LAYOUT_IDS[0] ?? 'chronological-flow')
      : this.getForLens(lens);
  }

  /** Whether a layout arranges glyphs only (workspace blocks grid-placed separately). */
  glyphsOnlyFor(layoutId: string): boolean {
    return this.layouts.get(layoutId)?.glyphsOnly ?? false;
  }

  /** SpaceGraph plugin name for a registry layout id (null = positions/no-op). */
  surfaceFor(id: string): string | null {
    return this.layouts.get(id)?.surface ?? null;
  }

  surfaceForLens(lens: Lens): string | null {
    return this.surfaceFor(this.getForLens(lens));
  }

  /** Run a layout in the SpaceGraph renderer; returns completion for async surfaces. */
  runSurface(
    sg: SurfaceApi,
    layoutId: string,
    opts?: Record<string, unknown>
  ): void | Promise<void> {
    const def = this.layouts.get(layoutId);
    if (!def) return;
    if (def.surface) return sg.layout(def.surface, { ...def.surfaceOpts, ...opts });
    if (def.positions && sg.setPositions) {
      const positions = def.positions($workspaceGraph.get());
      const record: Record<string, [number, number, number]> = {};
      for (const [id, point] of positions) record[id] = [point.x, point.y, 0];
      sg.setPositions(record);
    }
  }

  /**
   * One relayout heuristic shared by both viewports: a topology change is worth
   * a new layout when the node count moves by more than `RELAYOUT_RATIO` or
   * `RELAYOUT_MIN_NODES`. An empty graph always lays out.
   */
  shouldRelayout(prevNodeCount: number, currentNodeCount: number): boolean {
    if (prevNodeCount === 0) return true;
    return (
      Math.abs(currentNodeCount - prevNodeCount) >
      Math.max(RELAYOUT_MIN_NODES, prevNodeCount * RELAYOUT_RATIO)
    );
  }
}

export const layoutRegistry = new LayoutRegistryImpl();

layoutRegistry.register({
  id: 'cose',
  label: 'Cose',
  surface: 'force-layout',
  // Organic spread (Batch 21): wider spacing, near-zero gravity, and a longer
  // hotter run let clusters settle apart like a flock instead of a heap.
  surfaceOpts: {
    spacing: 170,
    gravity: 0.08,
    repulsion: 16000,
    attraction: 0.008,
    temperature: 140,
    iterations: 90,
  },
});

layoutRegistry.register({
  id: 'concentric',
  label: 'Concentric',
  recommendedFor: ['goal'],
  surface: 'radial-layout',
});

layoutRegistry.register({
  id: 'breadthfirst',
  label: 'Breadthfirst',
  recommendedFor: ['contradiction'],
  surface: 'hierarchical-layout',
});

layoutRegistry.register({
  id: 'preset',
  label: 'Preset',
  surface: null,
});

layoutRegistry.register({
  id: 'concentric-urgency',
  label: 'Urgency',
  recommendedFor: ['goal'],
  surface: 'radial-layout',
});

// SpaceGraph-native layouts with deterministic positions fallback.
for (const [id, label, surface] of [
  ['circular', 'Circular', 'circular-layout'],
  ['grid', 'Grid', 'grid-layout'],
] as const) {
  layoutRegistry.register({ id, label, surface });
}

layoutRegistry.register({
  id: 'cluster',
  label: 'Cluster',
  surface: 'cluster-layout',
  surfaceOpts: { clusterBy: 'kind' },
});

for (const [id, label, surface] of [
  ['tree', 'Tree', 'tree-layout'],
  ['spectral', 'Spectral', 'spectral-layout'],
] as const) {
  layoutRegistry.register({ id, label, surface });
}

/**
 * Conversation layouts (§5.3, Phase 2.2) arrange the semantic conversation, not
 * the reasoning graph. Positions come from the pure `conversationPositions`
 * projection, so the placement is deterministic and unit-testable.
 */
for (const id of CONVERSATION_LAYOUT_IDS) {
  layoutRegistry.register({
    id,
    label: CONVERSATION_LAYOUT_CATALOG[id].label,
    scope: 'conversation',
    surface: null,
    positions: (graph) => conversationPositions(graph, id as ConversationLayoutId),
  });
}

/**
 * Reasoning layouts (§3.4, Phase 3) arrange the reasoning structure: provenance
 * chains, the gate pipeline, contradictions and resource lanes.
 */
const REASONING_LENSES: Record<ReasoningLayoutId, Lens> = {
  'reasoning-provenance': 'belief',
  'derivation-hierarchy': 'belief',
  'gate-pipeline': 'belief',
  'contradiction-neighborhood': 'contradiction',
  'budget-resource': 'goal',
};

for (const id of REASONING_LAYOUT_IDS) {
  layoutRegistry.register({
    id,
    label: REASONING_LAYOUT_CATALOG[id].label,
    recommendedFor: [REASONING_LENSES[id]],
    surface: null,
    positions: (graph) => reasoningPositions(graph, id),
  });
}
