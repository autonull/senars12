import { $activeLens, $lensViewport, $viewport } from '../core/index';

/**
 * Viewport synchronization utilities shared between 2D and 3D graph viewports.
 * Encapsulates the per-lens viewport persistence pattern used by both cytoscape and SpaceGraph.
 */

/**
 * Persist the current viewport state for the active lens.
 */
export function persistViewport(getViewport: () => { x: number; y: number; zoom: number }): void {
  const vp = getViewport();
  const lens = $activeLens.get();
  $lensViewport.set({ ...$lensViewport.get(), [lens]: vp });
}

/**
 * Restore the initial viewport on first mount.
 */
export function restoreInitialViewport(
  mounted: { current: boolean },
  setViewport: (vp: { x: number; y: number; zoom: number }) => void
): void {
  if (mounted.current) return;
  mounted.current = true;
  const vp = $viewport.get();
  setViewport(vp);
}

/**
 * Restore the viewport for the current lens.
 */
export function restoreLensViewport(
  mounted: { current: boolean },
  setViewport: (vp: { x: number; y: number; zoom: number }) => void
): void {
  if (!mounted.current) return;
  const lens = $activeLens.get();
  const vp = $lensViewport.get()[lens];
  if (vp) setViewport(vp);
}

/**
 * Standard viewport interface for 2D/3D implementations.
 */
export type ViewportSetter = (vp: { x: number; y: number; zoom: number }) => void;

/**
 * Creates a viewport sync object with standard methods.
 * Both cytoscape and SpaceGraph implementations can use this to avoid duplication.
 */
export function createViewportSync(
  getRenderer: () => {
    pan?: (p?: { x: number; y: number }) => { x: number; y: number } | void;
    zoom?: (z?: number) => number | void;
    setCamera?: (pos: [number, number, number], target: [number, number, number]) => void;
  } | null,
  mounted: { current: boolean },
  is3D = false
): {
  restoreViewport: ViewportSetter;
  restoreLensViewport: () => void;
  persistViewport: () => void;
} {
  const setViewport: ViewportSetter = (vp) => {
    const r = getRenderer();
    if (!r) return;
    if (is3D && r.setCamera) {
      r.setCamera([vp.x, 500 * vp.zoom, vp.y], [vp.x, 0, vp.y]);
    } else if (!is3D && r.pan && r.zoom) {
      r.pan({ x: vp.x, y: vp.y });
      r.zoom(vp.zoom);
    }
  };

  return {
    restoreViewport: (vp) => {
      if (mounted.current) return;
      mounted.current = true;
      setViewport(vp);
    },
    restoreLensViewport: () => {
      if (!mounted.current) return;
      const lens = $activeLens.get();
      const vp = $lensViewport.get()[lens];
      if (vp) setViewport(vp);
    },
    persistViewport: () => {
      const r = getRenderer();
      if (!r) return;
      const vp =
        is3D && r.setCamera
          ? { x: 0, y: 0, zoom: 1 } // 3D viewport state handled differently
          : { x: r.pan?.()?.x ?? 0, y: r.pan?.()?.y ?? 0, zoom: r.zoom?.() ?? 1 };
      persistViewport(() => vp);
    },
  };
}

/**
 * Generic graph filter function that works with any node collection.
 * Returns a Set of node IDs that should be visible.
 */
export function filterNodes(
  nodes: Map<string, { isContradiction?: boolean; capabilities?: string[] }>,
  filter: string,
  capFilter: string,
  layer: string,
  layerVisible: (isWorkspace: boolean, layer: string) => boolean
): Set<string> {
  const matching: string[] = [];
  for (const [id, nd] of nodes) {
    const isWorkspace = false; // Override in caller
    let show = true;
    if (filter === 'contradiction') show = !!nd.isContradiction;
    else if (capFilter !== 'all') show = (nd.capabilities ?? []).includes(capFilter);
    if (show && !layerVisible(isWorkspace, layer)) show = false;
    if (show) matching.push(id);
  }
  return new Set(matching);
}
