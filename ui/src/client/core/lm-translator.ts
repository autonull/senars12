/**
 * Lazy, capability-gated LM translator parser. It is invisible when no LM
 * provider is reported by the engine and never blocks the symbolic path.
 */
import { $capabilities } from './capabilities';
import { $lmProvider } from './lm-provider';
import { awaitParserTranslation } from './parser-channel';
import type { Parser } from './parser';
import { send } from './ws-client';

const available = (): boolean => {
  const caps = $capabilities.get();
  return (
    (caps.has('language') || caps.has('lmTranslator')) &&
    $lmProvider.get().available &&
    $lmProvider.get().id !== 'unknown'
  );
};

export const lmTranslatorParser: Parser = {
  id: 'lm-translator',
  label: 'LM translator',
  description: 'Engine-configured LM translation of plain language to Narsese.',
  capabilities: ['natural-language', 'lm'],
  priority: 40,
  available,
  async parse(input, context) {
    if (context.signal?.aborted) return null;
    const { requestId, result } = awaitParserTranslation(context.signal);
    send({ type: 'parser.translate', requestId, text: input });
    const response = await result;
    if (!response) return null;
    if (context.signal?.aborted) return null;
    if (!response.ok || response.candidates.length === 0) {
      return { rejected: response.rejection ?? response.message ?? 'LM produced no formalization' };
    }
    const best = response.candidates.reduce((current, candidate) =>
      (candidate.confidence ?? 0) > (current.confidence ?? 0) ? candidate : current
    );
    const provider = response.provider ?? $lmProvider.get().id;
    return {
      parserId: 'lm-translator',
      text: best.narsese,
      taskType: best.taskType,
      confidence: best.confidence ?? 0.7,
      provenance: {
        parserId: 'lm-translator',
        parserLabel: `LM translator (${provider})`,
        method: 'nl2formal',
      },
      explanation: `Translated by ${provider}.`,
    };
  },
};
