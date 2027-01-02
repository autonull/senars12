export * from '@senars/ui-contract/core';

import type { Lens } from '@senars/core';
import { z } from 'zod';
import type { Density, Motion, Theme } from './config-schema';
import { DRAWER_SECTIONS, DRAWER_TABS, type DrawerSection, type DrawerTab } from './events';
import { GRAPH_LAYERS, type GraphLayer } from './graph-layer';
import type { LayoutScope } from './layout-ids';
import { isShellPreset, type ShellPresetId } from './ui-shell';
import type { ViewOptions } from './view-options';

export interface GraphModifierUrlState {
  readonly id: string;
  readonly params?: Readonly<Record<string, unknown>>;
}

export interface GraphEncodingUrlState {
  readonly size?: { readonly metric?: string; readonly range?: readonly [number, number] };
  readonly color?: {
    readonly metric?: string;
    readonly scale?: 'sequential' | 'truth' | 'categorical';
    readonly range?: readonly [number, number];
  };
  readonly opacity?: { readonly metric?: string };
  readonly label?: { readonly metric?: string };
  readonly edgeWidth?: { readonly metric?: string };
  readonly edgeColor?: {
    readonly metric?: string;
    readonly scale?: 'sequential' | 'truth' | 'categorical';
    readonly range?: readonly [number, number];
  };
  readonly edgeOpacity?: { readonly metric?: string };
}

export interface ViewScopeUrlState {
  readonly lens?: string;
  readonly layer?: GraphLayer;
  readonly layout?: string;
  readonly aspect?: string;
  readonly filter?: string | null;
  readonly capabilityFilter?: string;
  readonly shape?: 'graph' | 'table';
  readonly mode?: '2d' | '3d';
  readonly source?: string;
  readonly modifiers?: readonly GraphModifierUrlState[];
  readonly visualization?: string;
  readonly encoding?: GraphEncodingUrlState;
  readonly viewport?: { x: number; y: number; zoom: number };
  readonly selectedNodeId?: string | null;
  readonly selectedNodeIds?: string[];
  readonly focus?: string;
}

/** The UI state mirrored to the URL hash (non-shareable runtime extras stay local). */
export interface UrlState {
  lens: Lens;
  renderer?: string;
  layer?: GraphLayer;
  layout?: string;
  scope?: LayoutScope;
  focus?: string;
  page?: string;
  demo?: boolean;
  depth?: number;
  folded?: string[];
  viewport?: { x: number; y: number; zoom: number };
  /** Per-pane graph scope state (lens/layer/layout/camera/selection) by view-id. */
  views?: Record<string, ViewScopeUrlState>;
  search?: string;
  panels?: string[];
  drawer?: DrawerSection;
  drawerTab?: DrawerTab;
  theme?: Theme;
  density?: Density;
  motion?: Motion;
  defaultRenderer?: string;
  defaultLens?: Lens;
  shell?: ShellPresetId;
  viewOptions?: Record<string, Partial<ViewOptions>>;
}

const LENS_VALUES = ['belief', 'goal', 'contradiction'] as const;

const ViewportSchema = z.object({
  x: z.number().finite(),
  y: z.number().finite(),
  zoom: z.number().finite(),
});

const RangeSchema = z.object({
  metric: z.string().optional(),
  field: z.string().optional(),
  scale: z.enum(['sequential', 'truth', 'categorical']).optional(),
  min: z.number().finite().optional(),
  max: z.number().finite().optional(),
  range: z.tuple([z.number().finite(), z.number().finite()]).optional(),
});

const PartialViewOptionsSchema = z.object({
  density: z.enum(['comfortable', 'compact']).optional(),
  wrap: z.boolean().optional(),
  grid: z.boolean().optional(),
  fill: z.boolean().optional(),
  legend: z.boolean().optional(),
  sortable: z.boolean().optional(),
  lineNumbers: z.boolean().optional(),
});

const ModifierSchema = z.object({
  id: z.string(),
  params: z.record(z.string(), z.unknown()).optional(),
});

const ViewScopeUrlStateSchema = z.object({
  lens: z.string().optional(),
  layer: z.enum(GRAPH_LAYERS as unknown as [GraphLayer, ...GraphLayer[]]).optional(),
  layout: z.string().optional(),
  aspect: z.string().optional(),
  filter: z.string().nullable().optional(),
  capabilityFilter: z.string().optional(),
  shape: z.enum(['graph', 'table']).optional(),
  mode: z.enum(['2d', '3d']).optional(),
  source: z.string().optional(),
  modifiers: z.array(ModifierSchema).optional(),
  visualization: z.string().optional(),
  encoding: z
    .object({
      size: RangeSchema.optional(),
      color: RangeSchema.optional(),
      opacity: RangeSchema.optional(),
      label: RangeSchema.optional(),
      edgeWidth: RangeSchema.optional(),
      edgeColor: RangeSchema.optional(),
      edgeOpacity: RangeSchema.optional(),
    })
    .optional(),
  viewport: ViewportSchema.optional(),
  selectedNodeId: z.string().nullable().optional(),
  selectedNodeIds: z.array(z.string()).optional(),
  focus: z.string().optional(),
});

export const UrlStateSchema = z.object({
  lens: z.enum(LENS_VALUES).default('belief'),
  renderer: z.string().optional(),
  layer: z.enum(GRAPH_LAYERS as unknown as [GraphLayer, ...GraphLayer[]]).optional(),
  layout: z.string().optional(),
  scope: z.enum(['concept', 'conversation']).optional(),
  focus: z.string().optional(),
  page: z.string().optional(),
  demo: z.boolean().optional(),
  depth: z.number().finite().optional(),
  folded: z.array(z.string()).optional(),
  viewport: ViewportSchema.optional(),
  views: z.record(z.string(), ViewScopeUrlStateSchema).optional(),
  search: z.string().optional(),
  panels: z.array(z.string()).optional(),
  drawer: z.enum(DRAWER_SECTIONS as unknown as [DrawerSection, ...DrawerSection[]]).optional(),
  drawerTab: z.enum(DRAWER_TABS as unknown as [DrawerTab, ...DrawerTab[]]).optional(),
  theme: z.enum(['dark', 'light', 'auto']).optional(),
  density: z.enum(['comfortable', 'compact']).optional(),
  motion: z.enum(['reduced', 'normal']).optional(),
  defaultRenderer: z.string().optional(),
  defaultLens: z.enum(LENS_VALUES).optional(),
  shell: z.string().refine(isShellPreset).optional(),
  viewOptions: z.record(z.string(), PartialViewOptionsSchema).optional(),
});

export interface UrlStateParseResult {
  readonly state: Partial<UrlState>;
  readonly reason?: string;
}

const parseViewport = (value: string): UrlState['viewport'] | undefined => {
  const parts = value.split(',').map(Number);
  const [x, y, zoom] = parts;
  return typeof x === 'number' &&
    typeof y === 'number' &&
    typeof zoom === 'number' &&
    parts.length === 3 &&
    [x, y, zoom].every(Number.isFinite)
    ? { x, y, zoom }
    : undefined;
};

/**
 * Parse the URL hash into validated URL state. Unknown or invalid values are
 * dropped and reported so the shell can show why state fell back.
 */
export function parseUrlState(hash: string): UrlStateParseResult {
  const clean = hash.replace(/^#/, '');
  if (!clean) return { state: {} };
  const params = new URLSearchParams(clean);
  const candidate: Record<string, unknown> = {};
  const invalidKeys: string[] = [];

  const setString = (key: string) => {
    const value = params.get(key);
    if (value) candidate[key] = value;
  };
  const setCsv = (key: string) => {
    const value = params.get(key);
    if (value) candidate[key] = value.split(',').filter(Boolean);
  };
  const setNumber = (key: string) => {
    const value = params.get(key);
    if (value !== null) {
      const parsed = Number(value);
      if (Number.isFinite(parsed)) candidate[key] = parsed;
      else invalidKeys.push(key);
    }
  };
  const setEnum = (key: string, allowedSet?: ReadonlySet<string>) => {
    const value = params.get(key);
    if (!value) return;
    if (allowedSet && !allowedSet.has(value)) {
      invalidKeys.push(key);
      return;
    }
    candidate[key] = value;
  };

  setEnum('lens', new Set(LENS_VALUES));
  setString('renderer');
  const layer = params.get('layer');
  if (layer) {
    if ((GRAPH_LAYERS as readonly string[]).includes(layer)) candidate.layer = layer;
    else invalidKeys.push('layer');
  }
  setString('layout');
  setEnum('scope', new Set(['concept', 'conversation']));
  setString('focus');
  setString('page');
  if (params.get('demo') === '1') candidate.demo = true;
  setNumber('depth');
  const viewport = params.get('viewport');
  if (viewport) {
    const parsed = parseViewport(viewport);
    if (parsed) candidate.viewport = parsed;
    else invalidKeys.push('viewport');
  }
  const viewsParam = params.get('views');
  if (viewsParam) {
    try {
      const parsedViews: unknown = JSON.parse(viewsParam);
      if (parsedViews && typeof parsedViews === 'object' && !Array.isArray(parsedViews)) {
        candidate.views = parsedViews;
      } else {
        invalidKeys.push('views');
      }
    } catch {
      invalidKeys.push('views');
    }
  }
  setString('search');
  setCsv('panels');
  setEnum('drawer', new Set(DRAWER_SECTIONS));
  setEnum('drawerTab', new Set(DRAWER_TABS));
  setCsv('folded');
  setEnum('theme', new Set(['dark', 'light', 'auto']));
  setEnum('density', new Set(['comfortable', 'compact']));
  setEnum('motion', new Set(['reduced', 'normal']));
  setString('defaultRenderer');
  setEnum('defaultLens', new Set(LENS_VALUES));
  const shell = params.get('shell');
  if (shell) {
    if (isShellPreset(shell)) candidate.shell = shell;
    else invalidKeys.push('shell');
  }
  const viewOptions = params.get('viewOptions');
  if (viewOptions) {
    try {
      const parsedOptions: unknown = JSON.parse(viewOptions);
      if (parsedOptions && typeof parsedOptions === 'object' && !Array.isArray(parsedOptions)) {
        candidate.viewOptions = parsedOptions;
      } else {
        invalidKeys.push('viewOptions');
      }
    } catch {
      invalidKeys.push('viewOptions');
    }
  }

  const parsed = UrlStateSchema.safeParse(candidate);
  if (!parsed.success) {
    return {
      state: {},
      reason: `Invalid URL state ignored (${invalidKeys.join(', ') || 'schema mismatch'}).`,
    };
  }
  return {
    state: parsed.data,
    ...(invalidKeys.length
      ? { reason: `Invalid URL state ignored: ${invalidKeys.join(', ')}.` }
      : {}),
  };
}

/** Serialize URL state into a hash body (without the leading `#`). */
export function serializeUrlState(state: UrlState): string {
  const params = new URLSearchParams();
  params.set('lens', state.lens);
  if (state.renderer) params.set('renderer', state.renderer);
  if (state.layer && state.layer !== 'both') params.set('layer', state.layer);
  if (state.layout) params.set('layout', state.layout);
  if (state.scope && state.scope !== 'concept') params.set('scope', state.scope);
  if (state.focus) params.set('focus', state.focus);
  if (state.page) params.set('page', state.page);
  if (state.demo) params.set('demo', '1');
  if (state.depth) params.set('depth', String(state.depth));
  if (state.viewport)
    params.set('viewport', `${state.viewport.x},${state.viewport.y},${state.viewport.zoom}`);
  if (state.views && Object.keys(state.views).length > 0)
    params.set('views', JSON.stringify(state.views));
  if (state.search) params.set('search', state.search);
  if (state.panels?.length) params.set('panels', state.panels.join(','));
  if (state.drawer) params.set('drawer', state.drawer);
  if (state.drawerTab) params.set('drawerTab', state.drawerTab);
  if (state.folded?.length) params.set('folded', state.folded.join(','));
  if (state.theme) params.set('theme', state.theme);
  if (state.density) params.set('density', state.density);
  if (state.motion) params.set('motion', state.motion);
  if (state.defaultRenderer) params.set('defaultRenderer', state.defaultRenderer);
  if (state.defaultLens) params.set('defaultLens', state.defaultLens);
  if (state.shell && state.shell !== 'unified') params.set('shell', state.shell);
  if (state.viewOptions && Object.keys(state.viewOptions).length > 0)
    params.set('viewOptions', JSON.stringify(state.viewOptions));
  return params.toString();
}

/** Parse the current location hash through the one URL-state schema. */
export function parseLocationUrlState(): UrlStateParseResult {
  return parseUrlState(typeof window !== 'undefined' ? window.location.hash : '');
}

/** Mirror URL state into the location hash when it changed. */
export function writeLocationUrlState(state: UrlState): void {
  if (typeof window === 'undefined') return;
  const hash = serializeUrlState(state);
  if (window.location.hash.replace(/^#/, '') === hash) return;
  window.history.replaceState(null, '', `#${hash}`);
}

/** Build a full shareable permalink for the given URL state. */
export function permalinkForUrlState(state: UrlState): string {
  if (typeof window === 'undefined') return '';
  const hash = serializeUrlState(state);
  return `${window.location.origin}${window.location.pathname}${window.location.search}#${hash}`;
}

/** Set or remove one hash parameter without duplicating URL parsing outside this adapter. */
export function setLocationHashParam(key: string, value: string | null): void {
  if (typeof window === 'undefined') return;
  const params = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  if (value === null) params.delete(key);
  else params.set(key, value);
  const hash = params.toString();
  window.history.replaceState(
    null,
    '',
    `${window.location.pathname}${window.location.search}${hash ? `#${hash}` : ''}`
  );
}
