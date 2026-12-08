/**
 * The loaded mutation-class table (TODO15 §1.3/S2c).
 *
 * Rows live in the genome (single declaration site, `MUTATION_CLASSES`);
 * this module types them for the kernel class engine. The kernel owns the
 * engine and the protected-status guarantee — this table is the content.
 */
import { MUTATION_CLASSES } from '@senars/generated';
import type { MutationClassDescriptor } from '@senars/kernel/admission';

/** All mutation-class rows, keyed rows flattened with their ids. */
export const MUTATION_CLASS_TABLE: readonly MutationClassDescriptor[] = Object.entries(
  MUTATION_CLASSES
).map(([id, row]) => ({ id, ...row }));
