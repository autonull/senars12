import { z } from 'zod';
import type { Capability } from '../core/capability.js';
import { createCapability } from '../core/capability.js';
import type { Signal } from '../core/types.js';

export interface LayoutingConfig {
  readonly grid: GridConfig;
  readonly flex: FlexConfig;
  readonly split: SplitConfig;
  readonly tabs: TabsConfig;
  readonly responsive: ResponsiveConfig;
}

export interface GridConfig {
  readonly areas?: Record<string, string>;
  readonly rows?: string;
  readonly cols?: string;
  readonly gap?: string;
}

export interface FlexConfig {
  readonly direction?: 'row' | 'column' | 'row-reverse' | 'column-reverse';
  readonly wrap?: 'nowrap' | 'wrap' | 'wrap-reverse';
  readonly justify?: 'start' | 'center' | 'end' | 'between' | 'around' | 'evenly';
  readonly align?: 'start' | 'center' | 'end' | 'stretch' | 'baseline';
  readonly gap?: string;
}

export interface SplitConfig {
  readonly orientation?: 'horizontal' | 'vertical';
  readonly sizes?: number[];
  readonly minSizes?: number[];
  readonly maxSizes?: number[];
}

export interface TabsConfig {
  readonly variant?: 'line' | 'enclosed' | 'soft';
  readonly activation?: 'auto' | 'manual';
  readonly orientation?: 'horizontal' | 'vertical';
}

export interface ResponsiveConfig {
  readonly breakpoints?: Record<string, string>;
  readonly containerQueries?: boolean;
}

export interface LayoutingApi {
  readonly layout: (container: HTMLElement, config: LayoutingConfig) => void;
  readonly measure: (element: HTMLElement) => DOMRect;
  readonly breakpoint: Signal<string>;
  readonly onResize: (callback: (size: { width: number; height: number }) => void) => () => void;
}

export const LayoutingCapability = createCapability<LayoutingConfig, LayoutingApi>({
  name: 'layouting',
  version: '1.0.0',
  configSchema: z.object({
    grid: z
      .object({
        areas: z.record(z.string(), z.string()).optional(),
        rows: z.string().optional(),
        cols: z.string().optional(),
        gap: z.string().optional(),
      })
      .optional(),
    flex: z
      .object({
        direction: z.enum(['row', 'column', 'row-reverse', 'column-reverse']).optional(),
        wrap: z.enum(['nowrap', 'wrap', 'wrap-reverse']).optional(),
        justify: z.enum(['start', 'center', 'end', 'between', 'around', 'evenly']).optional(),
        align: z.enum(['start', 'center', 'end', 'stretch', 'baseline']).optional(),
        gap: z.string().optional(),
      })
      .optional(),
    split: z
      .object({
        orientation: z.enum(['horizontal', 'vertical']).optional(),
        sizes: z.array(z.number()).optional(),
        minSizes: z.array(z.number()).optional(),
        maxSizes: z.array(z.number()).optional(),
      })
      .optional(),
    tabs: z
      .object({
        variant: z.enum(['line', 'enclosed', 'soft']).optional(),
        activation: z.enum(['auto', 'manual']).optional(),
        orientation: z.enum(['horizontal', 'vertical']).optional(),
      })
      .optional(),
    responsive: z
      .object({
        breakpoints: z.record(z.string(), z.string()).optional(),
        containerQueries: z.boolean().optional(),
      })
      .optional(),
  }),
  defaultConfig: {
    grid: {},
    flex: {},
    split: {},
    tabs: {},
    responsive: {},
  },
  api: {} as LayoutingApi,
  defaultImpl: (config, emit) => {
    const currentBreakpoint = 'desktop';

    return {
      layout: (container: HTMLElement, layoutConfig: LayoutingConfig) => {
        container.style.display = 'grid';
        if (layoutConfig.grid?.areas) {
          container.style.gridTemplateAreas = Object.entries(layoutConfig.grid.areas)
            .map(([k, v]) => `'${v}'`)
            .join(' ');
        }
        if (layoutConfig.grid?.rows) container.style.gridTemplateRows = layoutConfig.grid.rows;
        if (layoutConfig.grid?.cols) container.style.gridTemplateColumns = layoutConfig.grid.cols;
        if (layoutConfig.grid?.gap) container.style.gap = layoutConfig.grid.gap;
      },
      measure: (element: HTMLElement) => element.getBoundingClientRect(),
      breakpoint: {
        value: currentBreakpoint,
        subscribe: () => () => {},
        map: () => ({ value: '', subscribe: () => () => {} }),
        filter: () => ({ value: '', subscribe: () => () => {} }),
        debounce: () => ({ value: '', subscribe: () => () => {} }),
        distinct: () => ({ value: '', subscribe: () => () => {} }),
      } as unknown as Signal<string>,
      onResize: (callback: (size: { width: number; height: number }) => void) => {
        const ro = new ResizeObserver((entries) => {
          for (const entry of entries) {
            callback({ width: entry.contentRect.width, height: entry.contentRect.height });
          }
        });
        ro.observe(document.body);
        return () => ro.disconnect();
      },
    };
  },
  dependencies: ['theming'],
});
