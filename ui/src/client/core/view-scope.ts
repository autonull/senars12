/**
 * ViewportScope — per-view reactive state for independent graph views.
 *
 * Each graph-surface instance gets its own scope, so multiple graph views can
 * each have independent zoom/pan, lens, layer, filter, shape, mode, aspect,
 * layout, and selection. Global atoms ($workspaceGraph, $graphNodes, etc.)
 * remain shared — only the view-specific state is scoped.
 */
import { atom, type Writable, type Readable } from '../kernel/state';
import type { FocusRef } from '../framework/coordinates';
import type { ViewSeed } from '@senars/ui-contract/framework';

/** Initial values applied to a scope when it is first created (authored per-cell data). */
export type { ViewSeed };

export interface ViewportState {
  x: number;
  y: number;
  zoom: number;
}

/** Shape of a graph view: 'graph' renders the graph, 'table' renders notebook. */
export type GraphShape = 'graph' | 'table';

/** Renderer mode: '2d' or '3d'. */
export type GraphMode = '2d' | '3d';

export interface ViewScope {
  /** Viewport pan/zoom — independent per graph view. */
  viewport: Writable<ViewportState>;
  /** Active lens — independent per graph view. */
  lens: Writable<string>;
  /** Graph layer (both/concepts/conversation) — independent per graph view. */
  layer: Writable<string>;
  /** Graph filter (all/contradiction/etc.) — independent per graph view. */
  filter: Writable<string | null>;
  /** Graph capability filter — independent per graph view. */
  capabilityFilter: Writable<string>;
  /** Graph aspect (content/structure/etc.) — independent per graph view. */
  aspect: Writable<string>;
  /** Graph shape (graph/table) — independent per graph view. */
  shape: Writable<GraphShape>;
  /** Renderer mode (2d/3d) — independent per graph view. */
  mode: Writable<GraphMode>;
  /** Layout scope (breadthfirst/concentric/etc.) — independent per graph view. */
  layout: Writable<string>;
  /** Selected node IDs — independent per graph view. */
  selectedNodeIds: Writable<Set<string>>;
  /** Single focused node id — independent per graph view. */
  selectedNodeId: Writable<string | null>;
  /** Selected edge key — independent per graph view. */
  selectedEdgeId: Writable<string | null>;
  /** Focused node/ref id — independent per graph view. */
  focus: Writable<FocusRef | null>;
}

/** Create a fresh view scope with default values. */
export function createViewScope(): ViewScope {
  return {
    viewport: atom<ViewportState>({ x: 0, y: 0, zoom: 1 }),
    lens: atom<string>('belief'),
    layer: atom<string>('both'),
    filter: atom<string | null>(null),
    capabilityFilter: atom<string>('all'),
    aspect: atom<string>('content'),
    shape: atom<GraphShape>('graph'),
    mode: atom<GraphMode>('2d'),
    layout: atom<string>('breadthfirst'),
    selectedNodeIds: atom<Set<string>>(new Set()),
    selectedNodeId: atom<string | null>(null),
    selectedEdgeId: atom<string | null>(null),
    focus: atom<FocusRef | null>(null),
  };
}

/** Registry of view scopes by view-id. */
const viewScopes = new Map<string, ViewScope>();
/** Scopes that already received their one authored seed. */
const seededScopes = new Set<string>();

const applySeed = (scope: ViewScope, seed: ViewSeed): void => {
  if (seed.lens !== undefined) scope.lens.set(seed.lens);
  if (seed.layer !== undefined) scope.layer.set(seed.layer);
  if (seed.layout !== undefined) scope.layout.set(seed.layout);
  if (seed.aspect !== undefined) scope.aspect.set(seed.aspect);
  if (seed.filter !== undefined) scope.filter.set(seed.filter);
  if (seed.capabilityFilter !== undefined) scope.capabilityFilter.set(seed.capabilityFilter);
  if (seed.shape === 'graph' || seed.shape === 'table') scope.shape.set(seed.shape);
  if (seed.mode === '2d' || seed.mode === '3d') scope.mode.set(seed.mode);
};

/**
 * Get or create a scope for the given view-id. A seed applies once to the
 * scope, even if a chrome helper (glyph rail, minimap, toolbar) created the
 * scope first without one — mount order must not change the authored view.
 */
export function getViewScope(viewId: string, seed?: ViewSeed): ViewScope {
  let scope = viewScopes.get(viewId);
  if (!scope) {
    scope = createViewScope();
    viewScopes.set(viewId, scope);
  }
  if (seed && !seededScopes.has(viewId)) {
    seededScopes.add(viewId);
    applySeed(scope, seed);
  }
  return scope;
}

/** Remove a scope when its graph view is disposed. */
export function disposeViewScope(viewId: string): void {
  viewScopes.delete(viewId);
  seededScopes.delete(viewId);
}

/** All active view-ids. */
export function viewScopeIds(): string[] {
  return [...viewScopes.keys()];
}
