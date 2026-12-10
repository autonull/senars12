/**
 * Re-exported from @senars/protocol/lens-schema — the single source of truth
 * for lens schemas. (The local copy previously drifted; do not fork it here.)
 */

export type { BuiltinLens, LensSpec, ModulationSpec } from '@senars/protocol/lens-schema';
export {
  BUILTIN_LENS_IDS,
  builtinLensSpecs,
  isBuiltinLens,
  LensSpecSchema,
  lensSpecToJsonSchema,
  ModulationSchema,
} from '@senars/protocol/lens-schema';
