import type { FoldQueryContext, AnalyzerResult } from './types';

// ============================================================================
// Counterfactual → Imagination Faculty
// ============================================================================

export interface CounterfactualScenario {
  /** Scenario ID. */
  id: string;
  /** Description. */
  description: string;
  /** Premise (what if...). */
  premise: string;
  /** Predicted outcomes. */
  outcomes: Array<{ term: string; probability: number; utility: number }>;
  /** Confidence. */
  confidence: number;
}

/** Fold query: generate counterfactual scenarios (delegates to imagination faculty). */
export async function generateCounterfactualsFold(
  context: FoldQueryContext,
  premise: string,
  maxScenarios = 5
): Promise<AnalyzerResult<CounterfactualScenario[]>> {
  const log = context.getLog();
  const concepts = context.getConcepts();

  // Extract relevant concepts for the premise
  const relevantConcepts = concepts
    .filter((c) => c.term.toString().includes(premise) || premise.includes(c.term.toString()))
    .slice(0, 10);

  // Generate scenarios by exploring alternative paths in the log
  const scenarios: CounterfactualScenario[] = [];

  // Find similar past situations
  const similarEpisodes = log
    .filter((e) => e.type === 'episode' && JSON.stringify(e.payload).includes(premise))
    .slice(0, maxScenarios);

  for (let i = 0; i < Math.min(maxScenarios, similarEpisodes.length); i++) {
    const episode = similarEpisodes[i]!;
    const outcomes =
      (episode.payload.outcomes as Array<{ term: string; probability: number; utility: number }>) ??
      [];

    scenarios.push({
      id: `cf-${Date.now()}-${i}`,
      description: `Counterfactual: ${premise} (based on episode ${episode.payload.id})`,
      premise,
      outcomes,
      confidence: 0.6 + i * 0.05,
    });
  }

  // If no similar episodes, generate from concept combinations
  if (scenarios.length === 0 && relevantConcepts.length > 0) {
    for (let i = 0; i < Math.min(maxScenarios, relevantConcepts.length); i++) {
      const c = relevantConcepts[i]!;
      scenarios.push({
        id: `cf-${Date.now()}-${i}`,
        description: `What if ${premise} leads to ${c.term}?`,
        premise,
        outcomes: [{ term: c.term.toString(), probability: 0.5, utility: c.priority }],
        confidence: 0.4,
      });
    }
  }

  return {
    data: scenarios,
    meta: {
      queryName: 'counterfactuals',
      timestamp: Date.now(),
      logVersion: log.length,
      entriesScanned: log.length,
    },
  };
}
