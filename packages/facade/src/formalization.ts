import type { ConflictExplanation, Explanation, ExplanationSource } from '@senars/nl/explanation';
import { ExplanationGenerator } from '@senars/nl/explanation';
import type { Formalizer, PerceivedAdmission, PerceivedInterpretation } from '@senars/nl/formalizer';
import { createFormalizer, validateInterpretation } from '@senars/nl/formalizer';
import type { NLContext } from '@senars/nl/understanding';
import { TASK_PUNCTUATION } from '@senars/schemas/task';
import { getArgs, type Term, termParser, termsEqual } from '@senars/terms';
import type { NARFacadePort } from './ports';

const formalizerCache = new WeakMap<NARFacadePort, Formalizer>();
const explanationGeneratorCache = new WeakMap<NARFacadePort, ExplanationGenerator>();

export function getFormalizer(nar: NARFacadePort): Formalizer {
  if (!formalizerCache.has(nar)) {
    formalizerCache.set(nar, createFormalizer(nar.getLMClient()));
  }
  return formalizerCache.get(nar)!;
}

export function formalize(
  nar: NARFacadePort,
  text: string,
  ctx?: NLContext
): Promise<PerceivedInterpretation> {
  return getFormalizer(nar).nlToFormal(text, ctx);
}

export async function perceive(
  nar: NARFacadePort,
  text: string,
  ctx?: NLContext
): Promise<PerceivedAdmission> {
  const raw = await getFormalizer(nar).nlToFormal(text, ctx);
  const { interpretation: validated, rejected: invalid } = validateInterpretation(raw);
  const llm = validated.createdBy === 'llm-proposed';
  // Constitution admission (TODO16 §1.9) runs at two points, because the
  // gate normalizes candidates (relation subjects flatten to atoms, so a
  // relation clause cannot match the admitted payload): raw candidates are
  // refused pre-gate, admitted payloads are refused pre-store. A perceived
  // task joins memory through the same refusal as an `input` task.
  const constitutionRejected: { candidateId: string; reason: string }[] = [];
  const candidates = validated.candidates.filter((candidate) => {
    const parsed = termParser.parseTask(
      `${candidate.narsese}${TASK_PUNCTUATION[candidate.taskType]}`
    );
    if (!parsed?.term || !nar.violatesConstitution?.(parsed.term)) return true;
    nar.getSystemEventBus().emit('constitution:violation', { term: parsed.term.toString() });
    constitutionRejected.push({
      candidateId: candidate.candidateId,
      reason: `constitution: ${candidate.narsese}`,
    });
    return false;
  });
  const interpretation = { ...validated, candidates };
  const { admitted, rejected: gateRejected } = nar
    .getPerceptionGate()
    .admitFormalization(interpretation, llm ? 'LLM_PRIOR' : 'GENERAL', llm ? 'llm' : 'user');
  const stored: typeof admitted = [];
  for (const task of admitted) {
    const term = termParser.parse(task.term);
    if (term && nar.violatesConstitution?.(term)) {
      nar.getSystemEventBus().emit('constitution:violation', { term: task.term });
      constitutionRejected.push({ candidateId: '', reason: `constitution: ${task.term}` });
      continue;
    }
    nar.io.storeAdmitted(task);
    stored.push(task);
  }
  return {
    interpretation,
    admitted: stored,
    rejected: [
      ...(interpretation.rejection ? [{ candidateId: '', reason: interpretation.rejection }] : []),
      ...invalid,
      ...gateRejected,
      ...constitutionRejected,
    ],
  };
}

function getExplanationGenerator(nar: NARFacadePort): ExplanationGenerator {
  if (!explanationGeneratorCache.has(nar)) {
    const recorder = nar.getProcessor().getRecorder();
    const source: ExplanationSource = {
      firesByConclusion: (term) => recorder.firesByConclusion(term),
    };
    const lm = nar.getLMClient();
    const paraphrase = lm
      ? (input: import('@senars/nl/generation').GenerationInput) => getFormalizer(nar).formalToNl(input)
      : undefined;
    explanationGeneratorCache.set(nar, new ExplanationGenerator({ source, paraphrase }));
  }
  return explanationGeneratorCache.get(nar)!;
}

export async function explainDerivation(
  nar: NARFacadePort,
  conclusion: string | Term
): Promise<Explanation> {
  const term = typeof conclusion === 'string' ? conclusion : conclusion.toString();
  const explanation = await getExplanationGenerator(nar).explain(term);
  nar.getSystemEventBus().emit('explanation', {
    conclusion: explanation.conclusion,
    derivationIds: explanation.derivationIds,
    rules: explanation.rules,
    steps: explanation.steps,
    paraphrased: explanation.paraphrase !== undefined,
  });
  return explanation;
}

export function findContradictions(nar: NARFacadePort): Array<{ a: string; b: string }> {
  const terms = nar.memory
    .listConcepts()
    .filter((concept) => concept.topBelief() !== undefined)
    .map((concept) => concept.term);
  const pairs: Array<{ a: string; b: string }> = [];
  for (let i = 0; i < terms.length; i++) {
    for (let j = i + 1; j < terms.length; j++) {
      const [a, b] = [terms[i]!, terms[j]!];
      if (!termsEqual(a, b) && contradicts(a, b)) {
        pairs.push({ a: a.toString(), b: b.toString() });
      }
    }
  }
  return pairs;
}

function contradicts(a: Term, b: Term): boolean {
  if (termsEqual(a, b)) return true;
  const [aArg] = a.kind === 'negation' ? getArgs(a) : [];
  const [bArg] = b.kind === 'negation' ? getArgs(b) : [];
  return (!!aArg && termsEqual(aArg, b)) || (!!bArg && termsEqual(bArg, a));
}

export async function explainConflict(
  nar: NARFacadePort,
  a: string | Term,
  b: string | Term
): Promise<ConflictExplanation> {
  const asString = (term: string | Term) => (typeof term === 'string' ? term : term.toString());
  const conflict = await getExplanationGenerator(nar).explainConflict(asString(a), asString(b));
  nar.getSystemEventBus().emit('explanation', {
    conclusion: `${conflict.terms[0]} \u2295 ${conflict.terms[1]}`,
    derivationIds: conflict.derivationIds,
    rules: conflict.rules,
    steps: conflict.steps,
    paraphrased: false,
    conflict: true,
  });
  return conflict;
}
