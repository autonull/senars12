import { fromNarsese } from '@senars/terms/kernel-terms';
import type { Term } from '@senars/terms/kernel-terms';
import type { FoldQueryContext, AnalyzerResult } from './types';

function extractSubject(term: Term): string | null {
  const str = term.toString();
  const match = str.match(/<(.*?)\s/);
  return match?.[1] ?? null;
}

function containsSubterm(haystack: Term, needle: Term): boolean {
  return haystack.toString().includes(needle.toString());
}

// ============================================================================
// Quality Analyzer
// ============================================================================

export interface QualityAssessment {
  overall: number;
  coherence: number;
  relevance: number;
  completeness: number;
  timestamp: number;
}

/** Fold query: assess quality from log. */
export async function assessQualityFold(
  context: FoldQueryContext
): Promise<AnalyzerResult<QualityAssessment>> {
  const beliefs = context.getBeliefs();
  const goals = context.getGoals();
  const questions = context.getQuestions();
  const log = context.getLog();

  // Coherence: contradiction events
  const contradictionEvents = log.filter((e) => e.type === 'contradiction_detected').length;
  const coherence = Math.max(0, 1 - contradictionEvents * 0.1);

  // Relevance: belief-goal alignment
  let relevance = 0.5;
  if (goals.length > 0) {
    let relevant = 0;
    for (const goal of goals) {
      const goalSubject = extractSubject(goal.term);
      if (goalSubject) {
        const subjectTerm = fromNarsese(goalSubject);
        if (subjectTerm && beliefs.some((b) => containsSubterm(b.term, subjectTerm))) {
          relevant++;
        }
      }
    }
    relevance = relevant / goals.length;
  }

  // Completeness: question resolution
  let completeness = 0.5;
  if (questions.length > 0) {
    let answered = 0;
    for (const q of questions) {
      if (beliefs.some((b) => containsSubterm(b.term, q.term))) answered++;
    }
    completeness = answered / questions.length;
  }

  const overall = coherence * 0.4 + relevance * 0.3 + completeness * 0.3;

  return {
    data: { overall, coherence, relevance, completeness, timestamp: Date.now() },
    meta: {
      queryName: 'qualityAssessment',
      timestamp: Date.now(),
      logVersion: log.length,
      entriesScanned: log.length,
    },
  };
}
