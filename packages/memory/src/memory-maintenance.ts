import type { Term } from '@senars/terms';
import { shareOf, sortBy } from '@senars/util/collections';
import type { Concept, ConceptMergeResult } from './concept';
import type { LinkEntry } from './links/types';
import { filterByTerm } from './term-filter';

export interface MaintenanceContext {
  readonly size: number;
  listConcepts(): Concept[];
  removeConcept(term: Term): boolean;
  updateAllFocus(): void;
  findOrphanedLinks(): Concept[];
}

export function compactMemory(context: MaintenanceContext): void {
  const toRemove = sortBy(
    context.listConcepts().filter((c) => c.priority < 0.1 && c.totalTasks === 0),
    (c) => c.priority
  );

  toRemove.push(...context.findOrphanedLinks());
  // 10% of the store, not of the removal list: the two differ whenever the
  // list is the smaller pool, and shrinking the store is what bounds it.
  for (const concept of shareOf(toRemove, 0.1, 0, context.size)) {
    context.removeConcept(concept.term);
  }
  context.updateAllFocus();
}

export function mergeConcepts(concepts: Concept[]): ConceptMergeResult | null {
  if (concepts.length < 2) return null;
  const primary = concepts[0];
  if (!primary) return null;
  const others = concepts.slice(1);
  for (const other of others) {
    if (!primary.canMergeWith(other, 0.85)) return null;
  }
  return primary.mergeWith(others);
}

export function findOrphanedLinks(
  concepts: Iterable<Concept>,
  links: (term: Term) => LinkEntry[],
  hasConcept: (term: Term) => boolean
): Concept[] {
  return [...concepts].filter((concept) =>
    links(concept.term).some((link) => !hasConcept(link.targetTerm))
  );
}

export function removeConceptsMatching(
  context: Pick<MaintenanceContext, 'listConcepts' | 'removeConcept'>,
  pattern: string
): number {
  const toRemove = filterByTerm(context.listConcepts(), pattern);
  for (const concept of toRemove) {
    context.removeConcept(concept.term);
  }
  return toRemove.length;
}
