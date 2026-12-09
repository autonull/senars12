/**
 * The production constitution source (TODO16 §1.9): genome-declared
 * clauses, loaded like the mutation-class table (`mutation-classes.ts`).
 * Composition roots seed a NAR from these rows (`NARConfig.constitution`);
 * the refusal itself lives in the NAR (`setConstitution`), the processor
 * seam and the perceive path.
 */
import { CONSTITUTION_CLAUSES } from '@senars/generated';

/** Genome-declared constitution clauses (Narsese), the production default. */
export const DEFAULT_CONSTITUTION_CLAUSES: readonly string[] = CONSTITUTION_CLAUSES;
