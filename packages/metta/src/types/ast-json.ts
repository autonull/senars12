import * as v from 'valibot';
import type { MeTTaAtomJson } from './ast';

/** Validation schema for the shared `MeTTaAtomJson` conversion seam. */
export const MeTTaAtomJsonSchema: v.GenericSchema<MeTTaAtomJson> = v.lazy(
  () =>
    v.union([
      v.object({ kind: v.literal('symbol'), value: v.string() }),
      v.object({ kind: v.literal('variable'), name: v.string() }),
      v.object({ kind: v.literal('number'), value: v.number() }),
      v.object({ kind: v.literal('string'), value: v.string() }),
      v.object({
        kind: v.literal('expression'),
        operator: MeTTaAtomJsonSchema,
        args: v.array(MeTTaAtomJsonSchema),
      }),
      v.object({
        kind: v.literal('grounded'),
        op: v.string(),
        args: v.array(MeTTaAtomJsonSchema),
      }),
    ]) as v.GenericSchema<MeTTaAtomJson>
);
