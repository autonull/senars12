import type { Term, TermMap } from '@senars/terms';
import type { Concept } from './concept';
import type { LinkManager } from './links/LinkManager';
import { selectSimilar } from './similarity';
import { filterByTerm } from './term-filter';

export function findConcepts(
  concepts: TermMap<Concept>,
  pattern: string,
  limit: number
): Concept[] {
  return filterByTerm(concepts.values(), pattern, limit);
}

export function findSimilarConcepts(
  concepts: TermMap<Concept>,
  term: Term,
  limit: number
): Concept[] {
  return selectSimilar(concepts.values(), term, limit);
}

export function getRelatedConcepts(
  concepts: TermMap<Concept>,
  linkManager: LinkManager,
  term: Term,
  limit: number
): Concept[] {
  const concept = concepts.get(term);
  if (!concept) return [];

  const results = linkManager
    .getLinks(term, { maxResults: limit })
    .map((link) => concepts.get(link.targetTerm))
    .filter((c): c is Concept => !!c);

  if (results.length === 0) results.push(...findSimilarConcepts(concepts, term, limit));
  return results;
}
