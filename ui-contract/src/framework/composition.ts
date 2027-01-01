/**
 * Composition — the one data-driven model of an app's arrangement.
 *
 * An app is a *composition*: an ordered set of dumb surfaces (cells) arranged by
 * a layout, under global controls, addressed by URL. The shell owns the chrome;
 * surfaces only render content. Compositions are data — adding one is a registry
 * * entry, not a component.
 *
 * A cell is either a surface id (from the surface registry) or another
 * composition, so variety is unbounded without new code.
 */

import { createIdRegistry, type Registry } from '../core/registry-factory.js';
import type {
  Arrangement,
  ArrangementContext,
  Layout,
  RegisteredArrangement,
} from './arrangement-registry.js';
import {
  arrangementIds,
  arrangementsForLayout,
  arrangementsForShape,
  CORE_ARRANGEMENTS,
  getArrangement,
  getArrangements,
  hasArrangement,
  registerArrangement,
  registerCoreArrangements,
  resetArrangements,
} from './arrangement-registry.js';

/** How a composition's cells are arranged. */
export type LayoutId = 'auto' | 'h' | 'v' | 'grid' | 'hero' | 'rail';

/** Global controls applied to a whole composition (a subset are graph-specific). */
export interface Globals {
  /** Active lens (`belief | goal | contradiction | temporal`). */
  readonly lens?: string;
  /** Graph layer (`both | conversation | concepts`). */
  readonly layer?: string;
  /** Graph shape. */
  readonly shape?: 'graph' | 'table';
  /** Graph dimensionality. */
  readonly mode?: '2d' | '3d';
  /** Graph fit policy. */
  readonly fit?: 'legible' | 'fit';
  /** Active capability/kind filter. */
  readonly filter?: string;
}

/** Initial per-view state a graph cell seeds its scope with (applied once, at scope creation). */
export interface ViewSeed {
  readonly lens?: string;
  readonly layer?: string;
  readonly layout?: string;
  readonly mode?: string;
  readonly shape?: string;
  readonly aspect?: string;
  readonly filter?: string;
  readonly capabilityFilter?: string;
  readonly source?: string;
  readonly modifiers?: readonly { readonly id: string; readonly params?: Readonly<Record<string, unknown>> }[];
  readonly visualization?: string;
  readonly encoding?: Readonly<Record<string, unknown>>;
}

/** One slot in a composition: a surface id, or a nested composition. */
export type Cell =
  | {
      readonly surface: string;
      readonly area?: string;
      /**
       * Per-view scope id for graph surfaces (see `view-scope.ts`): cells with
       * distinct ids own independent viewport/lens/layout/selection state.
       * Absent means the shared global scope.
       */
      readonly viewId?: string;
      /** Starting lens/layer/layout/… for this cell's graph scope (`viewId` required). */
      readonly view?: ViewSeed;
    }
  | { readonly composition: Composition; readonly area?: string };

/** A named arrangement of cells under global controls. */
export interface Composition {
  readonly id: string;
  readonly name: string;
  /** Purpose group id for the preset switcher (TODO34 P4; glyph-registry purpose ids). */
  readonly purpose?: string;
  /** Glyph registry id prefixing this preset in the switcher (never rendered alone). */
  readonly glyphId?: string;
  readonly cells: readonly Cell[];
  readonly layout: LayoutId;
  readonly globals?: Globals;
  /** Custom grid template — overrides layout when present. */
  readonly columns?: string;
  readonly rows?: string;
  readonly areas?: string;
}

/** The one composition registry (presets). */
const compositionRegistry: Registry<string, Composition> = createIdRegistry();

/** Register a composition. */
export const registerComposition = (composition: Composition): Composition => {
  compositionRegistry.register(composition);
  return composition;
};

/** Get a registered composition by id. */
export const compositionFor = (id: string): Composition | undefined => compositionRegistry.get(id);

/** All registered compositions, in registration order. */
export const getCompositions = (): readonly Composition[] => compositionRegistry.all();

/** Clear the registry (test-only). */
export const resetCompositions = (): void => compositionRegistry.reset();

/** The surface id of a cell, when the cell is a surface (not a nested composition). */
export const cellSurface = (cell: Cell): string | undefined =>
  'surface' in cell ? cell.surface : undefined;

// Re-export arrangement registry
export {
  type Arrangement,
  type ArrangementContext,
  arrangementIds,
  arrangementsForLayout,
  arrangementsForShape,
  CORE_ARRANGEMENTS,
  getArrangement,
  getArrangements,
  hasArrangement,
  type Layout,
  type RegisteredArrangement,
  registerArrangement,
  registerCoreArrangements,
  resetArrangements,
};
