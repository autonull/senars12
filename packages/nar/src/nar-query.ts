import { askNaturalLanguage, askWithDerivation, explainConflict, explainDerivation, findContradictions, formalize, getFormalizer, perceive } from '@senars/facade/index';
import type { Concept } from '@senars/memory';
import type { ConflictExplanation, Explanation } from '@senars/nl/explanation';
import type { Formalizer, PerceivedAdmission, PerceivedInterpretation } from '@senars/nl/formalizer';
import type { NLContext } from '@senars/nl/understanding';
import { type Answer } from '@senars/query';
import type { Term } from '@senars/terms';
import type { BeliefTruth } from '@senars/terms/truth';
import { type Task } from '@senars/types';
import { selectTopN } from '@senars/util/collections';
import { type NARConfig } from './config';
import { NARControl } from './nar-control';

export abstract class NARQuery extends NARControl {

  getConcept(term: Term): Concept | undefined {
    return this.memory.getConcept(term);
  }

  listConcepts(): Concept[] {
    return this.memory.listConcepts();
  }

  clearMemory(): void {
    this.memory.clear();
  }

  getStatistics() {
    return this.memory.getStatistics();
  }

  getConfig(): NARConfig {
    return { ...this.config };
  }

  setConfig(updates: Partial<NARConfig>): void {
    Object.assign(this.config, updates);
    this.memory.setConfig(updates);
  }

  override attentionReport(): { concepts: Array<{ term: string; priority: number }>; total: number } {
    const concepts = this.memory.listConcepts();
    const top = selectTopN(concepts, 20, (c) => c.priority).map((c) => ({
      term: c.term.toString(),
      priority: c.priority,
    }));
    return { concepts: top, total: concepts.length };
  }

  loadDomain(domain: { name: string; beliefs: string[] }): void {
    for (const belief of domain.beliefs) this.io.input(belief);
  }

  async askNaturalLanguage(question: string): Promise<string> {
    return askNaturalLanguage(this.facade, question);
  }

  override getBeliefs(filter?: Record<string, unknown>): Task[] {
    return this.query.getBeliefs(filter);
  }

  getRevisionHistory(term: Term): Array<{
    truth: BeliefTruth;
    stampId: string;
    timestamp: number;
    source: 'input' | 'derivation' | 'revision' | 'inference';
  }> {
    return this.memory.getRevisionHistory(term);
  }

  override getGoals(filter?: Record<string, unknown>): Task[] {
    return this.query.getGoals(filter);
  }

  getQuestions(filter?: Record<string, unknown>): Task[] {
    return this.query.getQuestions(filter);
  }

  queryTerm(term: Term, filter?: Record<string, unknown>) {
    return this.query.query(term, filter);
  }

  ask(question: string | Term) {
    return this.query.ask(question);
  }

  /** Ask a question and attach a verified derivation trace when one exists (M8). */
  async askWithDerivation(question: string | Term): Promise<Answer> {
    return askWithDerivation(this.facade, question as string);
  }

  getDerivationHistory(task: Task) {
    return this.traceAPI.getDerivationHistory(task);
  }

  traceTerm(term: Term) {
    return this.traceAPI.trace(term);
  }

  explain(conclusion: Task) {
    return this.traceAPI.explain(conclusion);
  }

  /**
   * The formalizer bound to this runtime (CORE.19 C6): the hosted LM provider
   * when an LM is configured, the deterministic provider otherwise (D10).
   */
  getFormalizer(): Formalizer {
    return getFormalizer(this.facade);
  }

  /** Perceive an utterance as a formalization proposal, without admitting it. */
  formalize(text: string, ctx?: NLContext): Promise<PerceivedInterpretation> {
    return formalize(this.facade, text, ctx);
  }

  /**
   * The one neuro-symbolic admission path (CORE.19 C6.2): formalize, validate
   * with the firewall, admit through the perception gate, and store what was
   * admitted. Invalid candidates are rejected with a reason rather than faked.
   */
  async perceive(text: string, ctx?: NLContext): Promise<PerceivedAdmission> {
    return perceive(this.facade, text, ctx);
  }

  /**
   * Explain how `conclusion` was derived, from the kernel's own rule-fire
   * records (CORE.19 C6.4). The engine facts are always engine-derived; an LM
   * paraphrase, when configured, is a labeled extra. Announces the explanation
   * on the bus so a consumer can follow it without new contract surface.
   */
  async explainDerivation(conclusion: string | Term): Promise<Explanation> {
    return explainDerivation(this.facade, conclusion);
  }

  /**
   * Coexisting contradictory beliefs (CORE.19 C6.5): pairs of held beliefs whose
   * terms negate each other. Detection only — {@link explainConflict} cites the
   * provenance. Reads concept terms (the negation lives in its own concept) and
   * keeps only concepts that hold a belief.
   */
  findContradictions(): Array<{ a: string; b: string }> {
    return findContradictions(this.facade);
  }

  /**
   * Show a conflict between two contradicted beliefs and the provenance of each
   * side, from the kernel's own rule-fire records (CORE.19 C6.5). Announces the
   * explanation on the bus with `conflict: true`, so a consumer follows it
   * without new contract surface.
   */
  async explainConflict(a: string | Term, b: string | Term): Promise<ConflictExplanation> {
    return explainConflict(this.facade, a, b);
  }
}
