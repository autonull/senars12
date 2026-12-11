/**
 * The one source for graph layouts and the one relayout heuristic. A layout is
 * declared once with both renderer names — the Cytoscape options factory the 2D
 * viewport runs and the SpaceGraph plugin name the 3D viewport runs — so the two
 * viewports stay in step instead of each hardcoding a name that only one of them
 * understands (the 3D `layout('cose')` no-op this replaces).
 */

import type { Lens } from '@senars/core';
import type { Core, LayoutOptions, NodeSingular } from 'cytoscape';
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
import { type LayoutScope, registerLayoutId } from '../core/layout-ids';
import { densityFactor, NODE_GUTTER } from './graph-scaling';
import { lensMeta } from './lens-catalog';

const clamp = (value: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, value));

export type { LayoutScope };

export interface LayoutDefinition {
  id: string;
  label: string;
  /** Lenses this layout is recommended for (empty = any). Defaults to `concept`. */
  recommendedFor?: Lens[];
  /** The substrate a layout arranges; conversation layouts are workspace-only. */
  scope?: LayoutScope;
  /** Cytoscape (2D) options factory. */
  getLayout: (cy: Core, opts?: Record<string, unknown>) => LayoutOptions;
  /** SpaceGraph (3D) plugin name; null keeps the current node positions. */
  surface: string | null;
}

/** The subset of SpaceGraph the registry drives for 3D layouts. */
export interface SurfaceApi {
  layout(name: string, opts?: Record<string, unknown>): void | Promise<void>;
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

  /** SpaceGraph plugin name for a registry layout id (null = no 3D equivalent). */
  surfaceFor(id: string): string | null {
    return this.layouts.get(id)?.surface ?? null;
  }

  surfaceForLens(lens: Lens): string | null {
    return this.surfaceFor(this.getForLens(lens));
  }

  /** Run a layout in the 2D (Cytoscape) renderer. */
  runLayout(cy: Core, layoutId: string, opts?: Record<string, unknown>): void {
    const def = this.layouts.get(layoutId);
    if (def) cy.layout(def.getLayout(cy, opts)).run();
  }

  /** Run a layout in the 3D (SpaceGraph) renderer. */
  runSurface(sg: SurfaceApi, layoutId: string, opts?: Record<string, unknown>): void {
    const name = this.surfaceFor(layoutId);
    if (name) void sg.layout(name, opts);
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
  getLayout: (cy, opts) => {
    const count = cy.nodes().length;
    const area = cy.width() * cy.height();
    const density = densityFactor(count, area);
    // Density-aware parameters: denser graphs need more repulsion, longer edges, less gravity
    const nodeRepulsion = Math.round(10000 * density);
    const nodeOverlap = Math.round(4000 * density);
    // Connected centres settle near idealEdgeLength, so it must clear the
    // widest node's world width (workspace rects are 192) plus the gutter —
    // otherwise spring equilibrium overlaps chain neighbours by design.
    const widest = cy.nodes().reduce((max, n) => Math.max(max, n.width()), 0);
    const idealEdgeLength = Math.round(Math.max(130 * density, widest + NODE_GUTTER));
    const gravity = clamp(0.35 / density, 0.08, 0.5);
    const padding = Math.round(NODE_GUTTER * (1 + density * 0.5));
    return {
      name: 'cose',
      animate: true,
      animationDuration: 300,
      fit: (opts?.fit as boolean) ?? false,
      padding,
      nodeRepulsion: () => nodeRepulsion,
      nodeOverlap,
      idealEdgeLength: () => idealEdgeLength,
      gravity,
      ...opts,
    };
  },
  surface: 'force-layout',
});

layoutRegistry.register({
  id: 'concentric',
  label: 'Concentric',
  recommendedFor: ['goal'],
  getLayout: (cy, opts) => ({
    name: 'concentric',
    animate: true,
    animationDuration: 300,
    fit: (opts?.fit as boolean) ?? false,
    padding: NODE_GUTTER,
    concentric: (node: { data: (key: string) => number }) => node.data('priority') ?? 0,
    levelWidth: () => 3,
    ...opts,
  }),
  surface: 'radial-layout',
});

layoutRegistry.register({
  id: 'breadthfirst',
  label: 'Breadthfirst',
  recommendedFor: ['contradiction'],
  getLayout: (cy, opts) => ({
    name: 'breadthfirst',
    animate: true,
    animationDuration: 300,
    fit: (opts?.fit as boolean) ?? false,
    padding: NODE_GUTTER,
    directed: true,
    spacingFactor: 2.25,
    ...opts,
  }),
  surface: 'hierarchical-layout',
});

layoutRegistry.register({
  id: 'preset',
  label: 'Preset',
  getLayout: (_cy, opts) => ({
    name: 'preset',
    positions: undefined,
    ...opts,
  }),
  surface: null,
});

layoutRegistry.register({
  id: 'concentric-urgency',
  label: 'Urgency',
  recommendedFor: ['goal'],
  getLayout: (cy, opts) => ({
    name: 'concentric',
    animate: true,
    animationDuration: 300,
    fit: (opts?.fit as boolean) ?? false,
    padding: NODE_GUTTER,
    concentric: (node: any) => {
      return node.data('priority') ?? node.data('confidence') ?? 0;
    },
    levelWidth: () => 2,
    ...opts,
  }),
  surface: 'radial-layout',
});

/**
 * Conversation layouts (§5.3, Phase 2.2) arrange the semantic conversation, not
 * the reasoning graph. Positions come from the pure `conversationPositions`
 * projection, so the placement is deterministic and unit-testable; the registry
 * just runs them through a `preset` layout.
 */
for (const id of CONVERSATION_LAYOUT_IDS) {
  layoutRegistry.register({
    id,
    label: CONVERSATION_LAYOUT_CATALOG[id].label,
    scope: 'conversation',
    getLayout: (_cy, opts) => {
      const positions = conversationPositions($workspaceGraph.get(), id);
      return {
        name: 'preset',
        positions: (node: NodeSingular) => positions.get(node.id()) ?? node.position(),
        fit: (opts?.fit as boolean) ?? true,
        padding: 40,
        animate: false,
        ...opts,
      };
    },
    surface: null,
  });
}

/**
 * Reasoning layouts (§3.4, Phase 3) arrange the reasoning structure: provenance
 * chains, the gate pipeline, contradictions and resource lanes. Concept-scope
 * and deterministic, via the pure `reasoningPositions` projection.
 */
const REASONING_LENSES: Record<ReasoningLayoutId, Lens> = {
  'reasoning-provenance': 'belief',
  'gate-pipeline': 'belief',
  'contradiction-neighborhood': 'contradiction',
  'budget-resource': 'goal',
};

for (const id of REASONING_LAYOUT_IDS) {
  layoutRegistry.register({
    id,
    label: REASONING_LAYOUT_CATALOG[id].label,
    recommendedFor: [REASONING_LENSES[id]],
    getLayout: (_cy, opts) => {
      const positions = reasoningPositions($workspaceGraph.get(), id);
      return {
        name: 'preset',
        positions: (node: NodeSingular) => positions.get(node.id()) ?? node.position(),
        fit: (opts?.fit as boolean) ?? true,
        padding: 40,
        animate: false,
        ...opts,
      };
    },
    surface: null,
  });
}
