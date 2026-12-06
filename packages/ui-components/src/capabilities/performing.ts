import { z } from 'zod';
import type { Capability } from '../core/capability.js';
import { createCapability } from '../core/capability.js';

export interface PerformingConfig {
  readonly lazy: boolean;
  readonly virtual: boolean;
  readonly skeleton: boolean;
  readonly memo: boolean;
  readonly transition: boolean;
}

export interface PerformingApi {
  readonly Lazy: <T>(component: () => Promise<T>, fallback?: T) => T;
  readonly VirtualList: <T>(
    items: T[],
    render: (item: T, index: number) => HTMLElement,
    options?: VirtualListOptions
  ) => HTMLElement;
  readonly Skeleton: (variant: 'text' | 'card' | 'table' | 'chart') => HTMLElement;
  readonly Memo: <T extends HTMLElement>(component: T, deps: unknown[]) => T;
  readonly Transition: (element: HTMLElement, from: string, to: string, duration?: number) => void;
}

export interface VirtualListOptions {
  readonly itemHeight: number;
  readonly containerHeight: number;
  readonly overscan?: number;
}

export const PerformingCapability = createCapability<PerformingConfig, PerformingApi>({
  name: 'performing',
  version: '1.0.0',
  configSchema: z.object({
    lazy: z.boolean().default(false),
    virtual: z.boolean().default(false),
    skeleton: z.boolean().default(false),
    memo: z.boolean().default(false),
    transition: z.boolean().default(false),
  }),
  defaultConfig: { lazy: false, virtual: false, skeleton: false, memo: false, transition: false },
  api: {} as PerformingApi,
  defaultImpl: (config, emit) => ({
    Lazy: (component, fallback) => fallback as any,
    VirtualList: (items, render, options) => {
      const container = document.createElement('div');
      container.style.height = `${options?.containerHeight ?? 400}px`;
      container.style.overflow = 'auto';
      const itemHeight = options?.itemHeight ?? 50;
      const overscan = options?.overscan ?? 5;
      const start = Math.max(0, Math.floor(container.scrollTop / itemHeight) - overscan);
      const end = Math.min(
        items.length,
        start + Math.ceil(container.clientHeight / itemHeight) + overscan * 2
      );
      for (let i = start; i < end; i++) {
        const itemData = items[i];
        if (itemData === undefined) continue;
        const item = render(itemData, i);
        item.style.position = 'absolute';
        item.style.top = `${i * itemHeight}px`;
        item.style.height = `${itemHeight}px`;
        container.appendChild(item);
      }
      return container;
    },
    Skeleton: (variant) => {
      const el = document.createElement('div');
      el.className = `sg-skeleton sg-skeleton-${variant}`;
      return el;
    },
    Memo: (component, deps) => component,
    Transition: (element, from, to, duration = 200) => {
      element.style.transition = `all ${duration}ms ease`;
    },
  }),
  dependencies: [],
});
