/**
 * ViewportScope — per-viewport reactive state for independent graph views.
 *
 * Each graph-surface instance gets its own scope, so multiple graph views can
 * have independent zoom/pan, lens, layer, filter, and selection without
 * stepping on each other. Global atoms ($workspaceGraph, $graphNodes, etc.)
 * remain shared — only the view-specific state is scoped.
 */
import { atom, type Writable, type Readable } from '../kernel/state';

export interface ViewportState {
  x: number;
  y: number;
  zoom: number;
}
export interface ViewportScope {
  /** Viewport pan/zoom — independent per graph view. */
  viewport: Writable<ViewportState>;
  /** Active lens — independent per graph view. */
  lens: Writable<string>;
  /** Graph layer (both/concepts/conversation) — independent per graph view. */
  layer: Writable<string>;
  /** Graph filter (all/contradiction/etc.) — independent per graph view. */
  filter: Writable<string | null>;
  /** Selected node IDs — independent per graph view. */
  selectedNodeIds: Writable<Set<string>>;
  /** Single focused node id — independent per graph view. */
  selectedNodeId: Writable<string | null>;
}

/** Create a fresh viewport scope with default values. */
export function createViewportScope(
  initial: Partial<ViewportState> = {}
): ViewportScope {
  return {
    viewport: atom<ViewportState>({
      x: initial.x ?? 0,
      y: initial.y ?? 0,
      zoom: initial.zoom ?? 1,
    }),
    lens: atom<string>('belief'),
    layer: atom<string>('both'),
    filter: atom<string | null>(null),
    selectedNodeIds: atom<Set<string>>(new Set()),
    selectedNodeId: atom<string | null>(null),
  };
}

/** Registry of viewport scopes by view-id. */
const viewportScopes = new Map<string, ViewportScope>();

/** Get or create a scope for the given view-id. */
export function getViewportScope(viewId: string): ViewportScope {
  let scope = viewportScopes.get(viewId);
  if (!scope) {
    scope = createViewportScope();
    viewportScopes.set(viewId, scope);
  }
  return scope;
}

/** Remove a scope when its graph view is disposed. */
export function disposeViewportScope(viewId: string): void {
  viewportScopes.delete(viewId);
}

/** All active view-ids. */
export function viewportScopeIds(): string[] {
  return [...viewportScopes.keys()];
}
