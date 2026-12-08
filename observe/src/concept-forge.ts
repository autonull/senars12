import { parseNarseseComplete, type ParsedNarsese } from '@senars/terms/kernel-terms/codec/narsese';

type Term = ParsedNarsese['term'];

/**
 * Concept Forging - Ambiguity Resolution for NARS
 *
 * Takes ambiguous natural language and generates 2-3 Narsese interpretations.
 * Human selects the correct interpretation, providing reward signal to RLFP.
 */

export interface ConceptForgeInput {
  ambiguousText: string;
  context?: Record<string, any>;
}

export interface NarseseInterpretation {
  id: string;
  narsese: string;
  term: Term;
  confidence: number;
  sourceQuality: number;
  reasoning: string;
}

export interface ConceptForgeResult {
  input: string;
  interpretations: NarseseInterpretation[];
  selectedIndex?: number;
  timestamp: number;
}

/**
 * Generate Narsese interpretations from ambiguous natural language.
 * Uses pattern matching and template expansion to create multiple valid parses.
 */
export async function forgeConcepts(input: ConceptForgeInput): Promise<ConceptForgeResult> {
  const interpretations = generateInterpretations(input.ambiguousText, input.context);

  return {
    input: input.ambiguousText,
    interpretations,
    timestamp: Date.now(),
  };
}

function generateInterpretations(
  text: string,
  context?: Record<string, any>
): NarseseInterpretation[] {
  const lower = text.toLowerCase().trim();
  const interpretations: NarseseInterpretation[] = [];

  function parseTerm(narsese: string): ParsedNarsese {
    const result = parseNarseseComplete(narsese);
    if (!result.term) {
      throw new Error(`Failed to parse Narsese: ${narsese}`);
    }
    return result;
  }

  // Convert text to Narsese-safe identifiers (replace spaces with underscores)
  function toNarseseId(s: string): string {
    return s.replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_]/g, '');
  }

  // Pattern 4: Question form -> query (checked first to win over "is"/"means")
  if (
    lower.endsWith('?') ||
    lower.startsWith('what ') ||
    lower.startsWith('who ') ||
    lower.startsWith('how ') ||
    lower.startsWith('which ')
  ) {
    const query = toNarseseId(
      lower
        .replace(/^what\s+(is\s+)?/, '')
        .replace(/^who\s+(is\s+)?/, '')
        .replace(/\?$/, '')
        .trim()
    );

    interpretations.push({
      id: 'question-inheritance',
      narsese: `(${query} --> $what)?`,
      term: parseTerm(`(${query} --> $what)?`).term,
      confidence: 0.9,
      sourceQuality: 0.95,
      reasoning: `Query: What is "${query}"? (inheritance)`,
    });

    interpretations.push({
      id: 'question-implication',
      narsese: `(${query} ==> $what)?`,
      term: parseTerm(`(${query} ==> $what)?`).term,
      confidence: 0.7,
      sourceQuality: 0.8,
      reasoning: `Query: What does "${query}" imply? (implication)`,
    });

    return interpretations.sort((a, b) => b.confidence - a.confidence).slice(0, 3);
  }

  // Pattern 1: "X is Y" or "X means Y" -> inheritance
  if (lower.includes(' is ') || lower.includes(' means ')) {
    const parts = lower.split(lower.includes(' is ') ? ' is ' : ' means ');
    if (parts.length === 2) {
      const subj = toNarseseId(parts[0]!.trim());
      const pred = toNarseseId(parts[1]!.replace(/\?$/, '').trim());

      interpretations.push({
        id: 'inheritance',
        narsese: `(${subj} --> ${pred}).`,
        term: parseTerm(`(${subj} --> ${pred}).`).term,
        confidence: 0.85,
        sourceQuality: 0.9,
        reasoning: `Direct inheritance: "${subj}" is a type of "${pred}"`,
      });

      // Alternative: similarity
      interpretations.push({
        id: 'similarity',
        narsese: `(${subj} <-> ${pred}).`,
        term: parseTerm(`(${subj} <-> ${pred}).`).term,
        confidence: 0.65,
        sourceQuality: 0.7,
        reasoning: `Similarity: "${subj}" is similar to "${pred}"`,
      });
    }
  }

  // Pattern 2: "X causes Y" or "X leads to Y" -> implication
  if (lower.includes(' causes ') || lower.includes(' leads to ') || lower.includes(' implies ')) {
    const parts = lower.split(
      lower.includes(' causes ')
        ? ' causes '
        : lower.includes(' leads to ')
          ? ' leads to '
          : ' implies '
    );
    if (parts.length === 2) {
      const antecedent = toNarseseId(parts[0]!.trim());
      const consequent = toNarseseId(parts[1]!.replace(/\?$/, '').trim());

      const implicationNarsese = `(${antecedent} ==> ${consequent}).`;

      interpretations.push({
        id: 'implication',
        narsese: implicationNarsese,
        term: parseTerm(implicationNarsese).term,
        confidence: 0.8,
        sourceQuality: 0.85,
        reasoning: `Predictive implication: "${antecedent}" predicts "${consequent}"`,
      });

      // Alternative: sequential (infix conjunction)
      const sequentialNarsese = `(${antecedent} & ${consequent}).`;
      interpretations.push({
        id: 'sequential',
        narsese: sequentialNarsese,
        term: parseTerm(sequentialNarsese).term,
        confidence: 0.6,
        sourceQuality: 0.65,
        reasoning: `Sequential: "${antecedent}" and "${consequent}"`,
      });
    }
  }

  // Pattern 3: "X has Y" or "X contains Y" -> property/part
  if (lower.includes(' has ') || lower.includes(' contains ')) {
    const parts = lower.split(lower.includes(' has ') ? ' has ' : ' contains ');
    if (parts.length === 2) {
      const whole = toNarseseId(parts[0]!.trim());
      const part = toNarseseId(parts[1]!.replace(/\?$/, '').trim());

      interpretations.push({
        id: 'property',
        narsese: `(${whole} --> ${part}).`,
        term: parseTerm(`(${whole} --> ${part}).`).term,
        confidence: 0.75,
        sourceQuality: 0.8,
        reasoning: `Property: "${whole}" has property "${part}"`,
      });

      interpretations.push({
        id: 'part',
        narsese: `(${part} --> ${whole}).`,
        term: parseTerm(`(${part} --> ${whole}).`).term,
        confidence: 0.55,
        sourceQuality: 0.6,
        reasoning: `Part-whole: "${part}" is part of "${whole}"`,
      });
    }
  }

  // Default: try to parse as-is
  if (interpretations.length === 0) {
    try {
      const parsed = parseTerm(text);
      interpretations.push({
        id: 'direct',
        narsese: text,
        term: parsed.term,
        confidence: 0.5,
        sourceQuality: 0.5,
        reasoning: 'Direct parse (no ambiguity resolution applied)',
      });
    } catch {
      // If parsing fails, create a fallback
      interpretations.push({
        id: 'fallback',
        narsese: `(concept --> ${toNarseseId(text)}).`,
        term: parseTerm(`(concept --> ${toNarseseId(text)}).`).term,
        confidence: 0.3,
        sourceQuality: 0.4,
        reasoning: 'Fallback: treated as unknown concept',
      });
    }
  }

  // Sort by confidence descending
  return interpretations.sort((a, b) => b.confidence - a.confidence).slice(0, 3);
}

/**
 * Record human selection for RLFP reward.
 * Positive reward for selection, negative for rejection of other options.
 */
export async function recordSelection(
  result: ConceptForgeResult,
  selectedIndex: number,
  rlfpLearner?: { reward: (reward: number, correlationId: string) => void }
): Promise<void> {
  result.selectedIndex = selectedIndex;

  if (rlfpLearner) {
    const selected = result.interpretations[selectedIndex];
    const rejected = result.interpretations.filter((_, i) => i !== selectedIndex);

    // Reward for correct selection
    if (selected) {
      rlfpLearner.reward(selected.confidence, `concept-forge:${selected.id}:accept`);
    }

    // Negative reward for rejected interpretations
    for (const r of rejected) {
      rlfpLearner.reward(-0.1 * r.confidence, `concept-forge:${r.id}:reject`);
    }
  }
}

/**
 * Update SourceQuality/Truth.confidence based on selection.
 */
export function updateTruthConfidence(
  result: ConceptForgeResult,
  truthUpdate: (term: Term, frequency: number, confidence: number) => void
): void {
  if (result.selectedIndex === undefined) return;

  const selected = result.interpretations[result.selectedIndex];
  if (selected) truthUpdate(selected.term, 1.0, selected.confidence);
}
