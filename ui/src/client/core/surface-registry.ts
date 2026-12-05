/**
 * The surface registry: the pure, DOM-free half of the surface contract. A
 * `SurfaceDescriptor` is data, so it can be enumerated by generators (stories,
 * gallery cells, a11y targets, docs) without importing a `LitElement`. The
 * component half (`surface.ts`) registers here when `defineSurface` runs.
 *
 * Re-exports from the unified framework surface (P2) while maintaining
 * backward compatibility with the existing descriptor shape.
 */

import {
  defaultPresentation,
  type SurfaceDescriptor as FrameworkSurfaceDescriptor,
  getSurfaces,
  type Placement,
  type Presentation,
  registerSurface,
  resolvedPresentation,
  type SurfaceA11y,
  type SurfaceBase,
  type SurfaceBinding,
  type SurfaceSource,
  surfaceFor,
  surfaceIdsByPlacement,
  surfaceIdsWhere,
  surfaceRegistry,
  surfacesByPlacement,
  surfacesWhere,
  surfaceTag,
} from '../framework/surface';

/** @deprecated Use the unified Placement from framework/surface.ts */
export type { Placement, Presentation, SurfaceA11y, SurfaceBase, SurfaceBinding, SurfaceSource };

/** Backward-compatible surface descriptor with placement + presentation. */
export interface SurfaceDescriptor extends FrameworkSurfaceDescriptor {}

/** The generic surface registry (unified). */
/** Every registered surface, in registration order. */
/** Filter surfaces by a predicate on the descriptor. */
/** Get surfaces by placement. */
/** Compute the custom-element tag for a surface. */
/** Default presentation for a placement. */
/** Merge a descriptor's presentation with placement defaults. */
export {
  defaultPresentation,
  getSurfaces,
  registerSurface,
  resolvedPresentation,
  surfaceFor,
  surfaceIdsByPlacement,
  surfaceIdsWhere,
  surfaceRegistry,
  surfacesByPlacement,
  surfacesWhere,
  surfaceTag,
};
