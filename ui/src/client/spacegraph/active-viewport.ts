import type { GraphSurfaceViewport } from './graph-surface';

const viewportRegistry = new Map<string, GraphSurfaceViewport>();
let activeSpaceGraphViewport: GraphSurfaceViewport | null = null;

export function getViewportInstance(key = 'default'): GraphSurfaceViewport | undefined {
  return viewportRegistry.get(key);
}

export function registerViewportInstance(
  instance: GraphSurfaceViewport,
  key = 'default'
): () => void {
  viewportRegistry.set(key, instance);
  return () => viewportRegistry.delete(key);
}

export function setActiveSpaceGraphViewport(instance: GraphSurfaceViewport | null): void {
  activeSpaceGraphViewport = instance;
}

export function getSpaceGraphViewport(): GraphSurfaceViewport | null {
  return activeSpaceGraphViewport;
}
