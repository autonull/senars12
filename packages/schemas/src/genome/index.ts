/**
 * Genome Definitions — Single source of truth for all schema declarations.
 *
 * This file contains ONLY data definitions split across modules.
 * Re-exports the unified `Defs` object and `Defs` type for backward compatibility.
 */

export * from './enums';
export * from './constants';
export * from './primitives';

import { enums } from './enums';
import { constants } from './constants';
import { primitives } from './primitives';

/** Unified genome definitions object (backward compatible). */
export const Defs = {
  enums,
  constants,
  primitives,
} as const;

/** Type of the unified genome definitions. */
export type Defs = typeof Defs;
