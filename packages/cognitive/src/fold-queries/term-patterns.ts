import type { Term } from '@senars/terms/kernel-terms';
import type { FoldQueryContext, AnalyzerResult } from './types';

// ============================================================================
// Term Pattern Analyzer
// ============================================================================

export interface TermPattern {
  term: string;
  frequency: number;
  coOccurrences: Map<string, number>;
  avgPriority: number;
  lastSeen: number;
}

/** Fold query: analyze term patterns from concepts. */
export async function analyzeTermPatternsFold(
  context: FoldQueryContext
): Promise<AnalyzerResult<TermPattern[]>> {
  const concepts = context.getConcepts();

  const termFreq = new Map<
    string,
    { count: number; priorities: number[]; coOccurrences: Map<string, number> }
  >();

  for (const concept of concepts) {
    const termStr = concept.term.toString();
    const entry = termFreq.get(termStr) ?? {
      count: 0,
      priorities: [],
      coOccurrences: new Map<string, number>(),
    };
    entry.count++;
    entry.priorities.push(concept.priority);
    termFreq.set(termStr, entry);
  }

  // Co-occurrences from log
  const log = context.getLog();
  for (const entry of log) {
    if (entry.type === 'terms_coactive') {
      const terms = entry.payload.terms as string[];
      for (let i = 0; i < terms.length; i++) {
        for (let j = i + 1; j < terms.length; j++) {
          const termI = terms[i]!;
          const termJ = terms[j]!;
          const entry1 = termFreq.get(termI);
          if (entry1) entry1.coOccurrences.set(termJ, (entry1.coOccurrences.get(termJ) ?? 0) + 1);
          const entry2 = termFreq.get(termJ);
          if (entry2) entry2.coOccurrences.set(termI, (entry2.coOccurrences.get(termI) ?? 0) + 1);
        }
      }
    }
  }

  const results: TermPattern[] = [];
  for (const [term, data] of termFreq) {
    if (data.count < 2) continue;
    const avgPriority = data.priorities.reduce((a, b) => a + b, 0) / data.priorities.length;
    results.push({
      term,
      frequency: data.count,
      coOccurrences: data.coOccurrences,
      avgPriority,
      lastSeen: Date.now(),
    });
  }

  results.sort((a, b) => b.frequency - a.frequency);

  return {
    data: results.slice(0, 50),
    meta: {
      queryName: 'termPatterns',
      timestamp: Date.now(),
      logVersion: log.length,
      entriesScanned: concepts.length,
    },
  };
}
