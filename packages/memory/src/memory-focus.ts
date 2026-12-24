import type { Term, TermMap } from '@senars/terms';
import { selectTopN } from '@senars/util/collections';
import type { Concept } from './concept';
import type { Focus } from './focus';
import type { Forgetting } from './lifecycle';

export function applyForgetting(
  concepts: TermMap<Concept>,
  forgetting: Forgetting,
  remove: (term: Term) => boolean
): void {
  const concept = forgetting.selectVictim(concepts.values());
  if (concept) remove(concept.term);
}

export function updateAllFocus(
  focus: Focus,
  concepts: TermMap<Concept>,
  maxConcepts: number
): void {
  focus.clearFocus();
  for (const concept of selectTopN(concepts.values(), maxConcepts, (c) => c.priority)) {
    focus.addToFocus(concept);
  }
}
