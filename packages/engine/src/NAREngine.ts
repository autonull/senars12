import type { CognitiveEvent } from '@senars/schemas';
import type { CognitiveStimulus, Context, Derivation, EngineId, ToolResult } from '@senars/types';
import { hasVariable } from '@senars/terms';
import { asBeliefTruth } from '@senars/terms/truth';
import { unique } from '@senars/util/collections';
import { DisposalRegistry } from '@senars/util/disposal';
import { errMsg } from '@senars/util/error';
import { createLogger } from '@senars/util/logger';
import { MAPPED_NAR_EVENTS, narEventToCognitive } from '@senars/events/bridge';
import { filterByTerm } from '@senars/memory/term-filter';
import { NAR } from '@senars/nar/core';
import { dispatchNarseseIntent } from '@senars/nl/narsese-intent';
import { DEFAULT_CONFIG } from '@senars/types/index';
import { BaseEngine } from './BaseEngine';

export type CognitiveEventEmitter = (event: CognitiveEvent) => void;

const logger = createLogger({ scope: 'nar-engine', level: 'debug' });

const normalizeTerm = (t: string): string =>
  t.replace(/\s+/g, '').replace(/[.!?]+$/, '').toLowerCase();

/** Relevance atoms of a stimulus term: word tokens (≥2 chars, so `a` cannot substring-match `animal`). */
const stimulusAtoms = (terms: readonly string[]): string[] =>
  unique(terms.flatMap((t) => t.toLowerCase().match(/[a-z][a-z0-9_-]*|\d{2,}/g) ?? []));

export class NAREngine extends BaseEngine {
  readonly id: EngineId = 'nar';
  readonly provides = new Set(['reasoning', 'query', 'belief-maintenance']);

  #nar: NAR;
  #emitCognitive?: CognitiveEventEmitter;
  /** Present exactly while the bridge is wired — its absence is the idempotency guard. */
  #unwire?: DisposalRegistry;

  constructor(nar?: NAR, emitCognitive?: CognitiveEventEmitter) {
    super();
    this.#nar = nar ?? new NAR(DEFAULT_CONFIG);
    this.#emitCognitive = emitCognitive;
  }

  get nar(): NAR {
    return this.#nar;
  }

  async reason(stimulus: CognitiveStimulus, context: Context): Promise<Derivation[]> {
    // One router for the whole repo: Narsese of which kind, or prose.
    const intent = dispatchNarseseIntent(stimulus.text);
    if (!intent) return this.reasonProse(stimulus);

    const clean = intent.text;
    const correlationId = stimulus.correlationId;
    try {
      const before = this.#beliefSnapshot();

      if (intent.kind === 'question') {
        await this.#nar.question(clean, correlationId);
        await this.#nar.run(5, undefined, correlationId);
        // The queried term is the sought answer, not an admitted input: never excluded.
        return this.#derivedSince(before, [clean], 5, false);
      }

      if (intent.kind === 'goal') {
        await this.#nar.goal(clean, undefined, correlationId);
        await this.#nar.run(3, undefined, correlationId);
        // As with questions, the goal term is sought — a matching belief is a conclusion.
        return this.#derivedSince(before, [clean], 3, false);
      }

      await this.#nar.believe(clean, undefined, correlationId);
      await this.#nar.run(3, undefined, correlationId);
      const derivations = this.#derivedSince(before, [clean], 3);
      logger.debug('derivations', { terms: derivations.map((d) => d.term) });
      return derivations;
    } catch (e) {
      logger.warn('reason failed', { error: errMsg(e) });
      return [];
    }
  }

  /**
   * Prose ingress (TODO16 §1.9 follow-up; return path N13-S2): formalize
   * through the one neuro-symbolic admission path (`NAR.perceive` —
   * firewall-validated, gate-admitted, constitution-refused), run the
   * admitted tasks, and return the conclusions derived from them — never
   * the admitted inputs themselves. No admissible candidate ⇒ no
   * derivations: narration stays synthesis-only exactly as before this
   * seam existed.
   */
  private async reasonProse(stimulus: CognitiveStimulus): Promise<Derivation[]> {
    try {
      const before = this.#beliefSnapshot();
      const admission = await this.#nar.perceive(stimulus.text);
      if (admission.admitted.length === 0) {
        // A prose wh-question often formalizes to no admissible belief,
        // yet the KB may already hold the derived answer from earlier
        // turns — surface recalled beliefs matching salient stimulus
        // tokens rather than reporting no derivations at all.
        const salient = (stimulus.text.toLowerCase().match(/[a-z][a-z0-9_-]*/g) ?? []).filter(
          (t) => t.length >= 4
        );
        return salient.length > 0 ? this.#derivedSince(before, salient, 5) : [];
      }
      await this.#nar.run(3, undefined, stimulus.correlationId);
      return this.#derivedSince(
        before,
        admission.admitted.map((t) => t.term),
        5
      );
    } catch (e) {
      logger.warn('reasonProse failed', { error: errMsg(e) });
      return [];
    }
  }

  #beliefSnapshot(): Set<string> {
    return new Set(this.#nar.getBeliefs().map((b) => b.term.toString()));
  }

  /**
   * Post-`run()` conclusions answering a stimulus (N13-S2): beliefs created
   * by this run, plus pre-existing beliefs matching the stimulus terms.
   * Admitted inputs are excluded unless the stimulus seeks the term
   * (question/goal), where a match is the answer. Exact answers rank
   * first, then fresh derivations, then recalled matches — capped,
   * deduped by term.
   */
  #derivedSince(
    before: ReadonlySet<string>,
    stimulusTerms: readonly string[],
    cap: number,
    excludeExact = true
  ): Derivation[] {
    const timestamp = Date.now();
    const normalized = stimulusTerms.map(normalizeTerm);
    const excluded = new Set(excludeExact ? normalized : []);
    const atoms = stimulusAtoms(stimulusTerms);
    const exact: Derivation[] = [];
    const fresh: Derivation[] = [];
    const recalled: Derivation[] = [];
    const seen = new Set<string>();
    for (const belief of this.#nar.getBeliefs()) {
      // A variable-bearing term is a schema fragment (rule premise, abduction
      // stand-in like `?cause --> …`), never a conclusion answering the
      // stimulus — returning it dresses narration in half-formed derivations
      // (N13 ?cause residual, S20).
      if (hasVariable(belief.term)) continue;
      const term = belief.term.toString();
      if (seen.has(term) || excluded.has(normalizeTerm(term))) continue;
      const isNew = !before.has(term);
      const isExact = normalized.includes(normalizeTerm(term));
      if (!isNew && !isExact && !atoms.some((a) => term.toLowerCase().includes(a))) continue;
      seen.add(term);
      const derivation: Derivation = {
        term,
        truth: asBeliefTruth(belief.truth),
        timestamp,
      };
      (isExact ? exact : isNew ? fresh : recalled).push(derivation);
    }
    return [...exact, ...fresh, ...recalled].slice(0, cap);
  }

  async query(pattern: string): Promise<unknown[]> {
    return filterByTerm(this.#nar.getBeliefs(), pattern);
  }

  async persist(): Promise<void> {
    // Delegated to NAR's internal persistence
  }

  async load(): Promise<void> {
    // Delegated to NAR's internal persistence
  }

  protected async doInitialize(): Promise<void> {
    if (this.#nar.getState() !== 'running') {
      await this.#nar.initialize();
      await this.#nar.start();
    }

    if (this.#emitCognitive) {
      this.#wireEventBridge();
    }
  }

  protected async doShutdown(): Promise<void> {
    await this.#unwireEventBridge();
    if (this.#nar.isRunning()) {
      await this.#nar.stop();
    }
  }

  protected override doAbsorb(result: ToolResult): void {
    // NAR can learn from tool results in future
  }

  /**
   * `initialize` is idempotent on the NAR but not on this bridge, so a second
   * call would double every subscriber and emit each event twice. Wiring is
   * therefore a paired unbind rather than a bare registration loop.
   */
  #wireEventBridge(): void {
    if (this.#unwire) return;
    const unwire = new DisposalRegistry();
    this.#unwire = unwire;
    const eventBus = this.#nar.getEventBus();
    const emitter = this.#emitCognitive;

    for (const eventKey of MAPPED_NAR_EVENTS) {
      const handler = (data: unknown) => {
        const cognitive = narEventToCognitive(eventKey, data);
        if (cognitive && emitter) emitter(cognitive);
      };
      eventBus.on(eventKey as string, handler);
      unwire.add(() => eventBus.off(eventKey as string, handler));
    }
  }

  async #unwireEventBridge(): Promise<void> {
    await this.#unwire?.disposeAll();
    this.#unwire = undefined;
  }
}
