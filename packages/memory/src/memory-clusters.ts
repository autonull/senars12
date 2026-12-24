import type { Term } from '@senars/terms';
import { atom, mentionsSymbol, TermSet } from '@senars/terms';
import type { LinkEntry } from './links/types';
import type { Concept } from './concept';

export interface ClusterContext {
  forEachConcept(fn: (concept: Concept) => void): void;
  getConcept(term: Term): Concept | undefined;
  getLinks(term: Term): LinkEntry[];
  addConcept(term: Term): Concept;
  addLink(source: Term, target: Term, priority: number): void;
}

export function findDenseClusters(
  context: ClusterContext,
  minSize = 3,
  minLinkStrength = 0.5
): Array<{ concepts: Concept[]; hasAbstract: boolean }> {
  const clusters: Array<{ concepts: Concept[]; hasAbstract: boolean }> = [];
  const visited = new TermSet();

  context.forEachConcept((concept) => {
    if (visited.has(concept.term)) return;

    const cluster = bfsCluster(context, concept, minLinkStrength, visited);
    if (cluster.length >= minSize) {
      clusters.push({
        concepts: cluster,
        hasAbstract: cluster.some(
          (c) => mentionsSymbol(c.term, 'abstract') || mentionsSymbol(c.term, 'category')
        ),
      });
    }
  });

  return clusters;
}

export function createAbstractConcept(
  context: ClusterContext,
  name: string,
  sourceConcepts: Concept[]
): Concept {
  const abstractTerm = atom(name);
  const concept = context.addConcept(abstractTerm);
  for (const source of sourceConcepts) {
    context.addLink(abstractTerm, source.term, 0.7);
  }
  return concept;
}

function bfsCluster(
  context: ClusterContext,
  start: Concept,
  minStrength: number,
  visited: TermSet
): Concept[] {
  const cluster: Concept[] = [];
  const queue: Concept[] = [start];
  visited.add(start.term);

  while (queue.length > 0) {
    const current = queue.shift()!;
    cluster.push(current);

    for (const link of context.getLinks(current.term)) {
      if (link.priority < minStrength) continue;
      const target = context.getConcept(link.targetTerm);
      if (!target || visited.has(target.term)) continue;

      visited.add(target.term);
      queue.push(target);
    }
  }

  return cluster;
}
