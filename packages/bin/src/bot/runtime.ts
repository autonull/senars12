/**
 * BotRuntime construction — assembles the shared state for `.command` surface.
 */

import { createBudget } from '@senars/budget';
import { DialogueCapture } from '@senars/dialogue';
import { cachePath } from '@senars/config';
import { SourceReputation } from '@senars/kernel';
import { providerKey } from '@senars/kernel/reputation-keys';
import { computeEvidenceId } from '@senars/lm/system-one/distill';
import { evaluateQuery } from '@senars/lm/system-one/head-ontology';
import { NLUnderstandingService, TranslationCache } from '@senars/nl';
import { makeId } from '@senars/util/id';
import type {
  GroundednessState,
  SystemOneBag,
  SystemOneHolder,
  TraceState,
} from '../commands/context';
import type { AgentFromEnvResult } from '../lib/lifecycle';

export type {
  BotRuntime,
  ConnectSpec,
  GroundednessState,
  ProvisionalState,
  RoutingState,
  SystemOneBag,
  SystemOneHolder,
  TraceState,
} from '../commands/context';

/** Min grade score for a conversation to be auto-captured into the distillation dataset. */
const DISTILL_CAPTURE_THRESHOLD = 0.7;

/** Phase E: egress-gate verdicts are verification signals for the narration channel. */
export function narrationKeys(): string[] {
  let provider: string | undefined;
  try {
    provider = resolveLMSettings().provider;
  } catch {
    provider = undefined;
  }
  const key = providerKey(provider);
  return key ? ['llm-narration', key] : ['llm-narration'];
}

/** Auto-capture a high-quality graded conversation into the distillation dataset. */
export async function captureDistillation(
  trace: TraceState,
  input: string,
  response: string,
  score: number,
  domain?: 'in-domain' | 'ood'
): Promise<void> {
  const { dataset, embeddingCache } = trace;
  if (!dataset || !embeddingCache || !response.trim()) return;
  try {
    const evidenceId = computeEvidenceId(input, response);
    const pointer = await embeddingCache.write(response);
    dataset.record(
      {
        evidenceId,
        rubric: 'groundedness',
        axis: 'epistemic',
        label: 'accepted',
        score,
        source: 'conversation',
        ...(domain ? { domain } : {}),
      },
      embeddingCache.read(pointer)
    );
  } catch {
    // Distillation capture is best-effort; never disrupt chat
  }
}

const DEFAULT_REPUTATION_PATH = cachePath('parameters', 'source-reputation');

/** Build the groundedness gate state. */
export function buildGroundednessState(wired: AgentFromEnvResult): GroundednessState {
  const nar = wired.nar;
  const systemOneGate = nar.getSystemOneGroundednessGate?.();
  const sourceReputation = new SourceReputation({ path: DEFAULT_REPUTATION_PATH });
  nar.setSourceReputation(sourceReputation);

  return {
    enabled: wired.appConfig.systemOne?.enabled === true,
    threshold: 0.7,
    gate: systemOneGate
      ? async (text: string, reputationKeys: readonly string[]) => {
          const ok = await systemOneGate(text, makeId());
          for (const key of reputationKeys) {
            sourceReputation.record(key, ok ? 'confirmed' : 'contradicted');
          }
          return ok;
        }
      : undefined,
  };
}

/** Build the trace state. */
export function buildTraceState(wired: AgentFromEnvResult): TraceState {
  const nar = wired.nar;
  const embeddingCache = nar.getSystemOneEmbeddingCache?.();
  const systemOne: SystemOneBag | undefined = (nar as unknown as { systemOne?: SystemOneBag })
    .systemOne;

  return {
    enabled: false,
    sampleRate: 0.1,
    grader: nar.getSystemOneTraceGrader?.(),
    dataset: systemOne?.dataset,
    embeddingCache,
  };
}

/** Build the enrich function for dialogue capture. */
export function buildEnrich(
  wired: AgentFromEnvResult,
  trace: TraceState
): ((input: { utterance: string; at?: number }) => Promise<unknown>) | undefined {
  const nar = wired.nar;
  const decider = nar.getSystemOneDecider?.();
  const embeddingCache = nar.getSystemOneEmbeddingCache?.();

  const understanding =
    wired.appConfig.dialogue?.captureAll === true
      ? new NLUnderstandingService(wired.lmService, new TranslationCache(), {
          structuredOnly: true,
        })
      : undefined;

  if (!decider && !understanding) return undefined;

  return async (input: { utterance: string; at?: number }) => {
    const [result, batch] = await Promise.all([
      decider && embeddingCache
        ? decider.decide({
            context: input.utterance,
            queries: [evaluateQuery('groundedness', 'Evaluate groundedness of the dialogue turn')],
            budget: createBudget({ maxCycles: 10, maxDepth: 2, maxMemoryOps: 100, maxLMCalls: 0 }),
          })
        : null,
      understanding?.understandCandidates(input.utterance).catch(() => null) ?? null,
    ]);

    return {
      ...(result
        ? {
            judgment: { abstained: result.abstained, band: result.band },
            provenance: result.provenance,
          }
        : {}),
      ...(batch?.candidates?.length ? { formalizations: batch.candidates } : {}),
    };
  };
}

/** Build the dialogue capture instance. */
export function buildDialogueCapture(
  wired: AgentFromEnvResult,
  enrich: ((input: { utterance: string; at?: number }) => Promise<unknown>) | undefined
): DialogueCapture {
  const nar = wired.nar;

  const understanding =
    wired.appConfig.dialogue?.captureAll === true
      ? new NLUnderstandingService(wired.lmService, new TranslationCache(), {
          structuredOnly: true,
        })
      : undefined;

  return new DialogueCapture({
    episodic: wired.episodicMemory,
    dataset: (wired.nar as unknown as SystemOneHolder).systemOne?.dataset,
    embeddingCache: nar.getSystemOneEmbeddingCache?.(),
    contrastive: nar.getSystemOneContrastive?.(),
    sourceKey: () => {
      try {
        const p = resolveLMSettings().provider;
        return p ? (providerKey(p) ?? 'user') : 'user';
      } catch {
        return 'user';
      }
    },
    ...(enrich ? { enrich: enrich as never } : {}),
    ...(understanding
      ? {
          formalize: (text: string) =>
            understanding
              .understandCandidates(text)
              .then((b) =>
                (b?.candidates ?? []).map((c) => ({ narsese: c.narsese, confidence: c.confidence }))
              ),
        }
      : {}),
    config: wired.appConfig.dialogue,
  });
}
