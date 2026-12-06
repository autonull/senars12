import type { ZodSchema } from 'zod';
import { z } from 'zod';
import type { Capability } from './capability.js';
import { createCapability } from './capability.js';

export interface ViewportState {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly scale: number;
  readonly rotation: number;
}

export interface RendererSnapshot {
  readonly data: unknown;
  readonly viewport: ViewportState;
  readonly timestamp: number;
}

export interface PatchOp {
  readonly type: 'add' | 'remove' | 'update' | 'move';
  readonly path: string;
  readonly value?: unknown;
  readonly index?: number;
}

export interface InteractionEvent {
  readonly type: 'click' | 'hover' | 'drag' | 'wheel' | 'key' | 'touch';
  readonly target: unknown;
  readonly position: { x: number; y: number };
  readonly nativeEvent: Event;
}

export type InteractionHandler = (event: InteractionEvent) => void;

export interface RendererCapabilities {
  readonly interactive: boolean;
  readonly layers: boolean;
  readonly lod: boolean;
  readonly physics: boolean;
  readonly projection: '2d' | '3d' | 'fractal';
}

export interface RendererBackend<TData = unknown, TConfig = unknown> {
  readonly name: string;
  readonly capabilities: RendererCapabilities;
  mount(host: HTMLElement, config: TConfig): Promise<void>;
  unmount(): Promise<void>;
  update(data: TData): Promise<void>;
  patch(ops: PatchOp[]): Promise<void>;
  getViewport(): ViewportState;
  setViewport(vp: ViewportState): Promise<void>;
  onInteraction(handler: InteractionHandler): () => void;
  snapshot(): RendererSnapshot;
  restore(snap: RendererSnapshot): Promise<void>;
}

export interface RenderingConfig {
  readonly backend: string;
  readonly projection: '2d' | '3d' | 'fractal';
  readonly lod: boolean;
  readonly physics: boolean;
  readonly layers: LayerConfig[];
}

export interface LayerConfig {
  readonly id: string;
  readonly type: 'nodes' | 'edges' | 'labels' | 'overlays' | 'custom';
  visible: boolean;
  order: number;
  readonly config: Record<string, unknown>;
}

export interface RenderingApi {
  readonly setBackend: (name: string) => Promise<void>;
  readonly setProjection: (projection: '2d' | '3d' | 'fractal') => Promise<void>;
  readonly getViewport: () => Promise<ViewportState>;
  readonly setViewport: (vp: ViewportState) => Promise<void>;
  readonly addLayer: (layer: LayerConfig) => void;
  readonly removeLayer: (layerId: string) => void;
  readonly setLayerVisible: (layerId: string, visible: boolean) => void;
  readonly setLayerOrder: (layerId: string, order: number) => void;
}

const backendRegistry = new Map<string, RendererBackend>();

export function registerBackend<TData, TConfig>(
  name: string,
  backend: RendererBackend<TData, TConfig>
): void {
  backendRegistry.set(name, backend);
}

export function getBackend<TData = unknown, TConfig = unknown>(
  name: string
): RendererBackend<TData, TConfig> | undefined {
  return backendRegistry.get(name) as RendererBackend<TData, TConfig> | undefined;
}

export function createBackend<TData = unknown, TConfig = unknown>(
  name: string,
  config?: TConfig
): RendererBackend<TData, TConfig> {
  const backend = getBackend<TData, TConfig>(name);
  if (!backend) {
    throw new Error(
      `Renderer backend '${name}' not found. Available: ${Array.from(backendRegistry.keys()).join(', ')}`
    );
  }
  return backend;
}

export const RenderingCapability = createCapability<RenderingConfig, RenderingApi>({
  name: 'rendering',
  version: '1.0.0',
  configSchema: z.object({
    backend: z.string().default('spacegraphjs'),
    projection: z.enum(['2d', '3d', 'fractal']).default('2d'),
    lod: z.boolean().default(true),
    physics: z.boolean().default(false),
    layers: z
      .array(
        z.object({
          id: z.string(),
          type: z.enum(['nodes', 'edges', 'labels', 'overlays', 'custom']),
          visible: z.boolean().default(true),
          order: z.number().default(0),
          config: z.record(z.string(), z.unknown()).default({}),
        })
      )
      .default([]),
  }),
  defaultConfig: {
    backend: 'spacegraphjs',
    projection: '2d',
    lod: true,
    physics: false,
    layers: [],
  },
  api: {} as RenderingApi,
  defaultImpl: (config, emit) => {
    let backend: RendererBackend<unknown, RenderingConfig> = createBackend<
      unknown,
      RenderingConfig
    >(config.backend);
    const mounted = false;
    const mutableConfig: {
      backend: string;
      projection: '2d' | '3d' | 'fractal';
      lod: boolean;
      physics: boolean;
      layers: LayerConfig[];
    } = { ...config, layers: [...config.layers] };

    return {
      setBackend: async (name: string) => {
        if (mounted) await backend.unmount();
        backend = createBackend<unknown, RenderingConfig>(name);
        if (mounted) await backend.mount(document.body, mutableConfig);
      },
      setProjection: async (projection: '2d' | '3d' | 'fractal') => {
        mutableConfig.projection = projection;
        if (mounted && 'setProjection' in backend) {
          await (backend as any).setProjection(projection);
        }
      },
      getViewport: async () => backend.getViewport(),
      setViewport: async (vp: ViewportState) => backend.setViewport(vp),
      addLayer: (layer: LayerConfig) => {
        mutableConfig.layers.push(layer);
        mutableConfig.layers.sort((a, b) => a.order - b.order);
      },
      removeLayer: (layerId: string) => {
        const idx = mutableConfig.layers.findIndex((l) => l.id === layerId);
        if (idx >= 0) mutableConfig.layers.splice(idx, 1);
      },
      setLayerVisible: (layerId: string, visible: boolean) => {
        const layer = mutableConfig.layers.find((l) => l.id === layerId);
        if (layer) layer.visible = visible;
      },
      setLayerOrder: (layerId: string, order: number) => {
        const layer = mutableConfig.layers.find((l) => l.id === layerId);
        if (layer) layer.order = order;
      },
    };
  },
  dependencies: ['layouting', 'interactive'],
});

export type RendererFactory<TData = unknown, TConfig = unknown> = (
  config: TConfig
) => RendererBackend<TData, TConfig>;

export const rendererFactories = new Map<string, RendererFactory<unknown, unknown>>();

export function registerRendererFactory<TData, TConfig>(
  name: string,
  factory: RendererFactory<TData, TConfig>
): void {
  rendererFactories.set(name, factory as RendererFactory<unknown, unknown>);
}

export function createRendererFromFactory<TData = unknown, TConfig = unknown>(
  name: string,
  config: TConfig
): RendererBackend<TData, TConfig> {
  const factory = rendererFactories.get(name);
  if (!factory) {
    throw new Error(`Renderer factory '${name}' not registered`);
  }
  return factory(config) as RendererBackend<TData, TConfig>;
}
