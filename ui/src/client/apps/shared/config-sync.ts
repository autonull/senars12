/**
 * Config sync — the one URL search adapter: `?preset=`, globals and layout.
 *
 * All values are validated through the WorkspaceState schemas; invalid values
 * fall back field-by-field and report a reason instead of silently breaking
 * the preset or atoms.
 */

import { FILTER_FACETS } from '../../core/filter-facets';
import { GRAPH_LAYER_FACETS } from '../../core/graph-layer-defs';
import {
  DEFAULT_WORKSPACE_GLOBALS,
  WorkspaceGlobalsSchema,
  WorkspaceStateSchema,
} from '../../core/workspace-state';
import {
  type Composition,
  compositionFor,
  type Globals,
  type LayoutId,
} from '../../framework/composition';
import { LAYOUT_IDS } from '../../framework/layout';
import {
  $activeLens,
  $activeRenderer,
  $graphFilter,
  $graphFit,
  $graphLayer,
  VIEWPORT_MODES,
} from '../../kernel/index';
import { LENS_FACETS } from '../../utils/lens-catalog';

/** The preset a fallback shell opens on when the URL names none. */
export const DEFAULT_PRESET = 'workspace-mission-control';

const SHAPES = ['graph', 'table'] as const;
const FITS = ['legible', 'fit'] as const;
export const FILTER_ALL = 'all';
const FILTER_VALUES = [FILTER_ALL, ...FILTER_FACETS.ids] as const;

const pick = <T extends string>(value: string | null, allowed: readonly T[], fallback: T): T =>
  value && (allowed as readonly string[]).includes(value) ? (value as T) : fallback;

export interface GlobalsParseResult {
  readonly globals: Required<Globals>;
  readonly reason?: string;
}

/** Resolve the global controls for a composition from a URL, falling back field-by-field. */
export function resolveGlobalsWithStatus(
  params: URLSearchParams,
  base: Globals = {}
): GlobalsParseResult {
  const invalid: string[] = [];
  const field = <T extends string>(
    key: string,
    allowed: readonly T[],
    fallback: T
  ): T => {
    const raw = params.get(key);
    if (!raw) return fallback;
    if ((allowed as readonly string[]).includes(raw)) return raw as T;
    invalid.push(key);
    return fallback;
  };
  const lens = field('lens', LENS_FACETS.ids, (base.lens ?? DEFAULT_WORKSPACE_GLOBALS.lens) as never);
  const layer = field('layer', GRAPH_LAYER_FACETS.ids, (base.layer ?? DEFAULT_WORKSPACE_GLOBALS.layer) as never);
  const shape = field('shape', SHAPES, (base.shape ?? DEFAULT_WORKSPACE_GLOBALS.shape) as never);
  const mode = field('mode', VIEWPORT_MODES, (base.mode ?? DEFAULT_WORKSPACE_GLOBALS.mode) as never);
  const fit = field('fit', FITS, (base.fit ?? DEFAULT_WORKSPACE_GLOBALS.fit) as never);
  const filter = field('filter', FILTER_VALUES, (base.filter ?? DEFAULT_WORKSPACE_GLOBALS.filter) as never);
  return {
    globals: { lens, layer, shape, mode, fit, filter },
    ...(invalid.length ? { reason: `Invalid URL globals ignored: ${invalid.join(', ')}.` } : {}),
  };
}

export function resolveGlobals(params: URLSearchParams, base: Globals = {}): Required<Globals> {
  return resolveGlobalsWithStatus(params, base).globals;
}

/** Resolve the layout id from a URL, falling back to the composition's own layout. */
export const resolveLayout = (params: URLSearchParams, base: LayoutId): LayoutId =>
  pick(params.get('layout'), LAYOUT_IDS, base);

export interface CompositionParseResult {
  readonly composition?: Composition;
  readonly reason?: string;
}

/** Resolve a composition plus any URL-state fallback reason. */
export function compositionFromUrlWithStatus(
  params: URLSearchParams,
  fallback?: Composition
): CompositionParseResult {
  const presetId = params.get('preset');
  const base = compositionFor(presetId ?? '') ?? fallback;
  if (!base) return { reason: presetId ? `Unknown preset "${presetId}"; using defaults.` : undefined };
  const reasons: string[] = [];
  if (presetId && !compositionFor(presetId)) {
    reasons.push(`Unknown preset "${presetId}"; using fallback.`);
  }
  const globalsResult = resolveGlobalsWithStatus(params, base.globals);
  if (globalsResult.reason) reasons.push(globalsResult.reason);
  const layoutRaw = params.get('layout');
  const layout = resolveLayout(params, base.layout);
  if (layoutRaw && layout !== layoutRaw) {
    reasons.push(`Invalid layout "${layoutRaw}" ignored.`);
  }
  const state = WorkspaceStateSchema.parse({
    preset: base.id,
    globals: globalsResult.globals,
  });
  return {
    composition: {
      ...base,
      layout,
      globals: state.globals,
    },
    ...(reasons.length ? { reason: reasons.join(' ') } : {}),
  };
}

/**
 * Resolve the composition a URL addresses: a registered preset (by `?preset=`,
 * or `fallback`) with its globals/layout overridden by explicit URL params.
 */
export function compositionFromUrl(
  params: URLSearchParams,
  fallback?: Composition
): Composition | undefined {
  return compositionFromUrlWithStatus(params, fallback).composition;
}

/** Serialize a composition to a shareable search string (always names the preset). */
export function compositionToSearch(composition: Composition): string {
  const state = WorkspaceStateSchema.parse({
    preset: composition.id,
    globals: composition.globals ?? {},
  });
  const params = new URLSearchParams();
  params.set('preset', state.preset ?? composition.id);
  params.set('layout', composition.layout);
  for (const [key, value] of Object.entries(state.globals)) {
    if (value !== undefined) params.set(key, String(value));
  }
  return `?${params.toString()}`;
}

/** Read the composition addressed by the current location search. */
export function compositionFromLocation(fallback?: Composition): CompositionParseResult {
  const search = typeof globalThis.location !== 'undefined' ? globalThis.location.search : '';
  return compositionFromUrlWithStatus(new URLSearchParams(search), fallback);
}

/** Write a composition to the location search through this adapter. */
export function syncCompositionToLocation(composition: Composition): void {
  if (typeof globalThis.history === 'undefined') return;
  globalThis.history.replaceState(null, '', compositionToSearch(composition));
}

/** Apply a composition's globals to the atoms the surfaces watch. */
export function applyGlobals(globals: Globals = {}): void {
  const parsed = WorkspaceGlobalsSchema.parse(globals);
  if (parsed.lens) $activeLens.set(parsed.lens as never);
  // Lens changes cascade into the layer; set the explicit layer after so it wins.
  if (parsed.layer) $graphLayer.set(parsed.layer as never);
  // shape + mode determine the renderer: table -> notebook, spatial+3d -> graph-3d, else graph-2d
  if (parsed.shape || parsed.mode) {
    const shape = parsed.shape ?? 'graph';
    const mode = parsed.mode ?? '2d';
    const renderer = shape === 'table' ? 'notebook' : mode === '3d' ? 'graph-3d' : 'graph-2d';
    $activeRenderer.set(renderer);
  }
  if (parsed.fit) $graphFit.set(parsed.fit);
  if (parsed.filter !== undefined)
    $graphFilter.set(parsed.filter === FILTER_ALL ? null : parsed.filter);
}

export { WorkspaceStateSchema };
