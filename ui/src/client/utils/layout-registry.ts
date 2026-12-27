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
  workspaceGridPositions,
  workspaceGridSize,
} from '../core/index';
import { type LayoutScope, registerLayoutId } from '../core/layout-ids';
import { densityFactor, NODE_GUTTER } from './graph-scaling';
import { kindClusterPositions } from './kind-cluster';
import { lensMeta } from './lens-catalog';

const clamp = (value: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, value));

/** Glyph nodes only. The `:not(.workspace)` selector matches every element in
 * Cytoscape 3.35 (verified live: 189/189), so filter by class instead. */
const glyphNodes = (cy: Core) => cy.nodes().not('.workspace');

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
  /**
   * Concept layouts that arrange only glyphs (N3): Cytoscape runs them on the
   * non-workspace collection, then grid-places workspace blocks — spring
   * equilibrium never has to clear a 192-wide rect again.
   */
  glyphsOnly?: boolean;
  /** SpaceGraph (3D) plugin name; null keeps the current node positions. */
  surface: string | null;
  /** Extra SpaceGraph layout options merged under the call-site options (Batch 21 organic tuning). */
  surfaceOpts?: Record<string, unknown>;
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

  /** Whether a layout arranges glyphs only (workspace blocks grid-placed separately). */
  glyphsOnlyFor(layoutId: string): boolean {
    return this.layouts.get(layoutId)?.glyphsOnly ?? false;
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
    if (!def) return;
    if (def.glyphsOnly) {
      const glyphs = glyphNodes(cy);
      if (glyphs.length) glyphs.layout(def.getLayout(cy, opts)).run();
      this.placeWorkspaceGrid(cy);
      return;
    }
    // Preset layouts position workspace blocks themselves — unlock the grid.
    cy.$('.workspace').unlock();
    cy.layout(def.getLayout(cy, opts)).run();
  }

  /**
   * Grid-place workspace blocks left of the glyph cloud (N3): the pure
   * projection owns the lattice, this only anchors it. With no glyphs the grid
   * centres on the origin (conversation-only graphs). Called after glyph-only
   * layouts and from the viewport workspace sync (late arrivals land between
   * relayouts) — one placement for both callers.
   */
  placeWorkspaceGrid(cy: Core): void {
    const workspace = cy.$('.workspace');
    if (!workspace.length) return;
    const glyphs = glyphNodes(cy);
    const grid = workspaceGridSize(workspace.length);
    const anchor = glyphs.length
      ? (() => {
          const box = glyphs.boundingBox();
          return { x: box.x1 - NODE_GUTTER - grid.width / 2, y: (box.y1 + box.y2) / 2 };
        })()
      : { x: 0, y: 0 };
    const positions = workspaceGridPositions($workspaceGraph.get(), anchor);
    workspace.forEach((node) => {
      const pos = positions.get(node.id());
      if (pos) node.position(pos);
      // Locked: no Cytoscape layout (incl. a glyph-collection cose still
      // animating from a pre-prune graph state) may scatter the grid.
      node.lock();
    });
  }

  /** Run a layout in the 3D (SpaceGraph) renderer. */
  runSurface(sg: SurfaceApi, layoutId: string, opts?: Record<string, unknown>): void {
    const name = this.surfaceFor(layoutId);
    if (name) void sg.layout(name, { ...this.get(layoutId)?.surfaceOpts, ...opts });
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
  glyphsOnly: true,
  getLayout: (cy, opts) => {
    // Glyph-only (N3): density and spring targets size to glyphs; workspace
    // rects are grid-placed by runLayout, never spring-laid-out.
    const glyphs = glyphNodes(cy);
    const count = glyphs.length || cy.nodes().length;
    const area = cy.width() * cy.height();
    const density = densityFactor(count, area);
    // Density-aware parameters: denser graphs need more repulsion, longer edges, less gravity
    const nodeRepulsion = Math.round(10000 * density);
    const nodeOverlap = Math.round(4000 * density);
    // Connected centres settle near idealEdgeLength, so it must clear the
    // widest glyph's world width plus the gutter.
    const widest = glyphs.reduce((max, n) => Math.max(max, n.width()), 0);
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
  // Organic spread (Batch 21): the SG defaults (spacing 120, gravity 0.1,
  // 50 iterations) collapse glyphs into an overlapping pile at the origin;
  // wider spacing, near-zero gravity, and a longer hotter run let clusters
  // settle apart like a flock instead of a heap.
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
  glyphsOnly: true,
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
  glyphsOnly: true,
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
  glyphsOnly: true,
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

// SpaceGraph-native layouts: 3D-first arrangements with 2D fallbacks so one
// layout selector drives both renderers.
for (const [id, label, surface, fallback] of [
  ['circular', 'Circular', 'circular-layout', 'circle'],
  ['grid', 'Grid', 'grid-layout', 'grid'],
] as const) {
  layoutRegistry.register({
    id,
    label,
    glyphsOnly: true,
    getLayout: (cy, opts) => ({
      name: fallback,
      animate: true,
      animationDuration: 300,
      fit: (opts?.fit as boolean) ?? false,
      padding: NODE_GUTTER,
      ...opts,
    }),
    surface,
  });
}

layoutRegistry.register({
  id: 'cluster',
  label: 'Cluster',
  glyphsOnly: true,
  surface: 'cluster-layout',
  surfaceOpts: { clusterBy: 'kind' },
  getLayout: (cy, opts) => {
    const glyphs = glyphNodes(cy);
    const positions = kindClusterPositions(
      glyphs.map((node) => ({ id: node.id(), data: node.data() as Record<string, unknown> }))
    );
    return {
      name: 'preset',
      positions: (node: NodeSingular) => positions.get(node.id()) ?? node.position(),
      animate: true,
      animationDuration: 300,
      fit: (opts?.fit as boolean) ?? false,
      padding: NODE_GUTTER,
      ...opts,
    };
  },
});

for (const [id, label, surface, fallback] of [
  ['tree', 'Tree', 'tree-layout', 'breadthfirst'],
  ['spectral', 'Spectral', 'spectral-layout', 'concentric'],
] as const) {
  layoutRegistry.register({
    id,
    label,
    glyphsOnly: true,
    getLayout: (cy, opts) => ({
      name: fallback,
      animate: true,
      animationDuration: 300,
      fit: (opts?.fit as boolean) ?? false,
      padding: NODE_GUTTER,
      ...opts,
    }),
    surface,
  });
}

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
