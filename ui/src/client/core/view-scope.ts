/**
 * ViewportScope — per-view reactive state for independent graph views.
 *
 * Each graph-surface instance gets its own scope, so multiple graph views can
 * each have independent zoom/pan, lens, layer, filter, shape, mode, aspect,
 * layout, and selection. Global atoms ($workspaceGraph, $graphNodes, etc.)
 * remain shared — only the view-specific state is scoped.
 */
import { atom, type Writable, type Readable } from '../kernel/state';
import { focusKey, parseFocusKey, type FocusRef } from '../framework/coordinates';
import type { ViewSeed } from '@senars/ui-contract/framework';
import type { ViewScopeUrlState } from './workspace-address';
import type { GraphEncodingSpec } from './graph-view-spec';
import type { GraphModifierInstance } from './graph-modifiers';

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
  /** Data source id (`auto` derives from the legacy layer). */
  source: Writable<string>;
  /** Ordered modifier pipeline. */
  modifiers: Writable<readonly GraphModifierInstance[]>;
  /** Visualization strategy id (`network`, `treemap`, `bubble`). */
  visualization: Writable<string>;
  /** Size/color/opacity/label encoding contract for data visualizations. */
  encoding: Writable<GraphEncodingSpec>;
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
    source: atom<string>('auto'),
    modifiers: atom<readonly GraphModifierInstance[]>([]),
    visualization: atom<string>('network'),
    encoding: atom<GraphEncodingSpec>({}),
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
/** Per-view URL state restored from the permalink (reapplied after a late seed). */
const urlScopeStates = new Map<string, ViewScopeUrlState>();
const urlAppliedScopes = new Set<string>();

const applySeed = (scope: ViewScope, seed: ViewSeed): void => {
  if (seed.lens !== undefined) scope.lens.set(seed.lens);
  if (seed.layer !== undefined) scope.layer.set(seed.layer);
  if (seed.layout !== undefined) scope.layout.set(seed.layout);
  if (seed.aspect !== undefined) scope.aspect.set(seed.aspect);
  if (seed.filter !== undefined) scope.filter.set(seed.filter);
  if (seed.capabilityFilter !== undefined) scope.capabilityFilter.set(seed.capabilityFilter);
  if (seed.shape === 'graph' || seed.shape === 'table') scope.shape.set(seed.shape);
  if (seed.mode === '2d' || seed.mode === '3d') scope.mode.set(seed.mode);
  if (seed.source !== undefined) scope.source.set(seed.source);
  if (seed.modifiers !== undefined) scope.modifiers.set([...seed.modifiers]);
  if (seed.visualization !== undefined) scope.visualization.set(seed.visualization);
  if (seed.encoding !== undefined) scope.encoding.set({ ...seed.encoding });
};

const applyScopeState = (scope: ViewScope, state: ViewScopeUrlState): void => {
  if (state.lens !== undefined) scope.lens.set(state.lens);
  if (state.layer !== undefined) scope.layer.set(state.layer);
  if (state.layout !== undefined) scope.layout.set(state.layout);
  if (state.aspect !== undefined) scope.aspect.set(state.aspect);
  if (state.filter !== undefined) scope.filter.set(state.filter);
  if (state.capabilityFilter !== undefined) scope.capabilityFilter.set(state.capabilityFilter);
  if (state.shape !== undefined) scope.shape.set(state.shape);
  if (state.mode !== undefined) scope.mode.set(state.mode);
  if (state.source !== undefined) scope.source.set(state.source);
  if (state.modifiers !== undefined) scope.modifiers.set([...state.modifiers]);
  if (state.visualization !== undefined) scope.visualization.set(state.visualization);
  if (state.encoding !== undefined) scope.encoding.set({ ...state.encoding });
  if (state.viewport !== undefined) scope.viewport.set({ ...state.viewport });
  if (state.selectedNodeId !== undefined) scope.selectedNodeId.set(state.selectedNodeId);
  if (state.selectedNodeIds !== undefined)
    scope.selectedNodeIds.set(new Set(state.selectedNodeIds));
  if (state.focus !== undefined) {
    const focus = parseFocusKey(state.focus);
    if (focus) scope.focus.set(focus);
  }
};

/** Snapshot every live view scope as shareable, serialisable URL state. */
export function viewScopesSnapshot(): Record<string, ViewScopeUrlState> {
  const snapshot: Record<string, ViewScopeUrlState> = {};
  for (const [viewId, scope] of viewScopes) {
    const viewport = scope.viewport.get();
    const selectedNodeIds = [...scope.selectedNodeIds.get()];
    const focus = scope.focus.get();
    snapshot[viewId] = {
      lens: scope.lens.get(),
      layer: scope.layer.get() as ViewScopeUrlState['layer'],
      layout: scope.layout.get(),
      aspect: scope.aspect.get(),
      filter: scope.filter.get(),
      capabilityFilter: scope.capabilityFilter.get(),
      shape: scope.shape.get(),
      mode: scope.mode.get(),
      source: scope.source.get(),
      ...(scope.modifiers.get().length > 0 ? { modifiers: [...scope.modifiers.get()] } : {}),
      visualization: scope.visualization.get(),
      ...(Object.keys(scope.encoding.get()).length > 0 ? { encoding: scope.encoding.get() } : {}),
      viewport: { x: viewport.x, y: viewport.y, zoom: viewport.zoom },
      selectedNodeId: scope.selectedNodeId.get(),
      ...(selectedNodeIds.length > 0 ? { selectedNodeIds } : {}),
      ...(focus ? { focus: focusKey(focus) } : {}),
    };
  }
  return snapshot;
}

/** Restore per-pane URL state into live scopes, or queue it for later mounts. */
export function hydrateViewScopes(views: Record<string, ViewScopeUrlState>): void {
  for (const [viewId, state] of Object.entries(views)) {
    urlScopeStates.set(viewId, state);
    const scope = viewScopes.get(viewId);
    if (scope) {
      applyScopeState(scope, state);
      urlAppliedScopes.add(viewId);
    }
  }
}

/**
 * Get or create a scope for the given view-id. A seed applies once to the
 * scope, even if a chrome helper (glyph rail, minimap, toolbar) created the
 * scope first without one — mount order must not change the authored view.
 * URL-provided per-pane state then overrides the authored seed, even when the
 * seed arrives after the scope was created unseeded.
 */
export function getViewScope(viewId: string, seed?: ViewSeed): ViewScope {
  let scope = viewScopes.get(viewId);
  if (!scope) {
    scope = createViewScope();
    viewScopes.set(viewId, scope);
  }
  const urlState = urlScopeStates.get(viewId);
  if (seed && !seededScopes.has(viewId)) {
    seededScopes.add(viewId);
    applySeed(scope, seed);
    if (urlState) {
      applyScopeState(scope, urlState);
      urlAppliedScopes.add(viewId);
    }
  } else if (urlState && !urlAppliedScopes.has(viewId)) {
    applyScopeState(scope, urlState);
    urlAppliedScopes.add(viewId);
  }
  return scope;
}

/** Remove a scope when its graph view is disposed. */
export function disposeViewScope(viewId: string): void {
  viewScopes.delete(viewId);
  seededScopes.delete(viewId);
  urlAppliedScopes.delete(viewId);
}

/** All active view-ids. */
export function viewScopeIds(): string[] {
  return [...viewScopes.keys()];
}

/** The shared fallback scope for unscoped graph views. */
export const GLOBAL_VIEW_ID = 'default';
export const getGlobalViewScope = (): ViewScope => getViewScope(GLOBAL_VIEW_ID);
