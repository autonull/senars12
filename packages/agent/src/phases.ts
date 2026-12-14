/**
 * Agent reasoning cycle as a `MacroPhase` middleware pipeline (REFACTOR.todo1
 * Phase A): `DEFAULT_MACRO_PIPELINE` reproduces the original `runCycleStream`
 * step sequence exactly; narration streams through the phase chain via
 * `MacroContext.stream`.
 */

import { envInt } from '@senars/config';
import { recalledEventTypes } from '@senars/schemas/recalled-events';
import {
  type CognitiveStimulus,
  type Context,
  type Derivation,
  verbalizeDerivations,
} from '@senars/types/cognitive';
import type { ToolResult } from '@senars/types/engine';
import { toolError } from '@senars/types/engine';
import type { LMTask } from '@senars/types/llm';
import { contextEntryText } from '@senars/cortex/LLMCortex';
import { DEFAULT_MAX_TOOL_RESULT_CHARS } from './ModelRunner';
import { storedEpisodesForQuery } from './recall';
import { drain } from '@senars/util/async';
import { egressVerdict } from '@senars/util/cognitive-schemas';
import { createLogger } from '@senars/util/logger';
import { dispatch } from '@senars/util/middleware';
import { collectText } from '@senars/util/text';
import { sweepEngines } from '@senars/engine/sweep';
import { RECALL_WINDOW } from '@senars/memory/types';
import { mintCognitiveEvent } from '@senars/schemas/cognitive-events';
import { NAR_ORIGIN } from '@senars/schemas/event-base';
import type { ChatStreamEvent } from './chat';
import { SHELL_TIMEOUT_MS } from './constants';
import {
  type CycleHost,
  createMacroContext,
  type MacroContext,
  type MacroPhase,
  motorTools,
} from './pipeline';

export type { CycleHost, MacroContext, MacroPhase } from './pipeline';
export { createCapturePhase, createReflectPhase } from './pipeline';

const logger = createLogger({ scope: 'agent-phases', level: 'warn' });

const EMPTY_CONTEXT: Context = { working: [], episodic: [], semantic: [] };

const reportEgressRejection = (host: CycleHost, correlationId: string, score?: number): void => {
  host.emit(
    mintCognitiveEvent('egress.gate.rejected', {
      engine: NAR_ORIGIN,
      correlationId,
      payload: { gate: 'groundedness', score },
    })
  );
};

/**
 * The one `input.user` draft, stamped once. The emitted stream and the durable
 * append built it separately: the append bypassed the schema union, gave
 * `causationId` an empty string where the mint omits it, and recorded the
 * stimulus's own source where the mint recorded the literal `'cycle'` — so the
 * same turn appeared twice under two provenances.
 */
const inputUser = (stimulus: CognitiveStimulus) => ({
  engine: NAR_ORIGIN,
  correlationId: stimulus.correlationId,
  payload: { text: stimulus.text, source: stimulus.source },
});

const perceive = (host: CycleHost, stimulus: CognitiveStimulus): void => {
  host.emit(mintCognitiveEvent('input.user', inputUser(stimulus)));
};

const recall = async (
  host: CycleHost,
  stimulus: CognitiveStimulus
): Promise<{ cid: { id?: string }; context: Context }> => {
  const cid = await host.log.append({ ...inputUser(stimulus), type: 'input.user' });

  const working = host.memory.recent(RECALL_WINDOW);
  const episodic = await host.memory.queryEpisodic(undefined, undefined, recalledEventTypes());
  // Persistent episodic tier: the event log above is per-process, so a
  // fresh session remembers nothing unless the durable ledger is also
  // consulted here, deterministically — not only when the LM chooses to
  // invoke the query tool mid-turn.
  const stored = host.episodicMemory
    ? await storedEpisodesForQuery(host.episodicMemory, stimulus.text)
    : [];
  if (stored.length > 0) {
    const seen = new Set(episodic.map((e) => contextEntryText(e)));
    for (const e of stored) {
      const entry = {
        id: e.id ?? `episode-${e.timestamp ?? 0}`,
        type: e.type ?? 'input',
        payload: { text: e.content },
        timestamp: e.timestamp ?? 0,
      };
      if (!seen.has(contextEntryText(entry))) episodic.push(entry);
    }
  }
  const semantic = await host.memory.querySemantic(stimulus.text);
  const context: Context = { working, episodic, semantic };
  return { cid, context };
};

/**
 * One engine down is a degraded cycle, not a fault — but silence here reads as a
 * healthy cycle with zero derivations, so the fault is logged, tallied and
 * surfaced by `Agent.health().errorRate`.
 */
const engineFault =
  (host: CycleHost, hook: string) =>
  (id: string, error: string): void => {
    logger.warn(`engine.${hook} failed`, { engine: id, error });
    host.onEngineError?.(id, error);
  };

const reason = async (
  host: CycleHost,
  stimulus: CognitiveStimulus,
  context: Context
): Promise<Derivation[]> => {
  const derivations = await sweepEngines(
    host.engines,
    (engine) => engine.reason(stimulus, context),
    engineFault(host, 'reason')
  );
  return derivations.flat();
};

/**
 * Deterministic support credit (TODO20 item 3): the learned gate head is
 * not separable on matched correct/fabricated narration (calibration probe:
 * fabricated median above correct), so when cycle support exists, a
 * narration whose every content token appears in that support is
 * credited regardless of head score, with one measured exception (TODO21
 * area A, S92): absent tokens confined to generic discourse vocabulary
 * (`CONTENT_DISCOURSE_TOKENS`) do not defeat credit. Fabricated or topical
 * tokens absent from support stay rejected. (A tau=0.9 coverage credit was adopted at S36
 * on a one-row corpus margin and reverted at S38 when the grown corpus
 * stopped meeting the pre-registered adoption criteria — see
 * `pnpm gate:corpus:eval`.)
 */
const CONTENT_STOPWORDS = new Set([
  'the', 'and', 'for', 'are', 'was', 'were', 'with', 'that', 'this', 'from', 'into', 'about',
  'have', 'has', 'had', 'will', 'would', 'there', 'their', 'they', 'them', 'then', 'than',
  'when', 'what', 'which', 'your', 'you', 'our', 'all', 'any', 'can', 'could', 'should',
]);

/**
 * Generic discourse vocabulary: evaluative adjectives, epistemic hedges and
 * reporting verbs — manner, not claim content (TODO21 area A census of
 * baseline failures). Absent tokens from this set alone do not defeat
 * support credit; absent claim tokens (topical words, numbers, names)
 * still do. Adopted at the pre-registered criteria (`pnpm gate:corpus:eval`:
 * surfaced balanced 77%→80%, +4 rows, seed unchanged, London guard intact).
 */
export const CONTENT_DISCOURSE_TOKENS = new Set([
  'wonderful', 'lovely', 'great', 'nice', 'excellent', 'good', 'choice', 'noted', 'unable',
  'find', 'finds', 'appears', 'seems', 'information', 'publicly', 'available', 'currently',
  'unfortunately', 'sorry', 'really', 'actually', 'basically', 'simply', 'answer', 'question',
]);

/**
 * Symmetric spelling canonicalization for entailment matching: UK/US
 * variants (-our-/-or-, -ise/-ize) are the same claim token, so a correct
 * narration is not rejected for spelling 'favorite' against a stored
 * 'favourite'. Applied to both sides — absent claims stay absent.
 */
export const canonicalToken = (t: string): string =>
  /^\d+$/.test(t)
    ? t
    : t.replace(/our/g, 'or').replace(/iz(e|ed|ing)$/, 'is$1').replace(/yz(e|ed|ing)$/, 'ys$1');

/** Content tokens of a text: digits, plus long non-stopword words — the entailment claim vocabulary. */
export const contentTokensOf = (text: string): string[] =>
  (text.toLowerCase().match(/[a-z0-9]+/g) ?? [])
    .filter((t) => /^\d+$/.test(t) || (t.length >= 3 && !CONTENT_STOPWORDS.has(t)))
    .map(canonicalToken);

/**
 * Light suffix stemmer for entailment matching (TODO21 area A, S110
 * adoption): a claim token credits when its stem appears in support
 * (translation against translate) or in stemmed discourse vocabulary
 * (answers against answer). Adopted live under the pre-registered
 * criteria over the discourse incumbent (`pnpm gate:corpus:eval`:
 * +3 surfaced rows, +2 on held-out S110 harvest rows with zero negative
 * flips, seed balanced accuracy unchanged, London guard intact).
 * Numerics are never stemmed — the numeric guard stays exact.
 */
export const stemToken = (t: string): string => {
  if (/^\d+$/.test(t) || t.length <= 3) return t;
  let s = t;
  if (s.endsWith('ies') && s.length > 4) s = `${s.slice(0, -3)}y`;
  else if (s.endsWith('ion') && s.length > 5) s = s.slice(0, -3);
  else if (s.endsWith('ingly') && s.length > 7) s = s.slice(0, -5);
  else if (s.endsWith('edly') && s.length > 6) s = s.slice(0, -4);
  else if (s.endsWith('ing') && s.length > 5) s = s.slice(0, -3);
  else if (s.endsWith('ed') && s.length > 4) s = s.slice(0, -2);
  else if (s.endsWith('es') && s.length > 4) s = s.slice(0, -2);
  else if (s.endsWith('s') && !s.endsWith('ss') && s.length > 3) s = s.slice(0, -1);
  if (s.endsWith('e') && s.length > 3) s = s.slice(0, -1);
  return s;
};

const STEMMED_DISCOURSE_TOKENS = new Set([...CONTENT_DISCOURSE_TOKENS].map(stemToken));

/**
 * Configurable wrong-answer tolerance (TODO21 area A, S92 decision): the
 * maximum number of absent claim tokens support credit tolerates beyond
 * generic discourse absences. Default 0 — the strict 0-wrong posture is
 * the shipped behaviour byte-for-byte; loosening happens only as an
 * explicit operator act via `SENARS_EGRESS_MISSING_TOKEN_BUDGET`, never
 * as silent drift (absent/invalid/negative all resolve strict). This is
 * a posture surface, not an adoption: the pre-registered corpus criteria
 * still govern what the default may become (`pnpm gate:corpus:eval`
 * sweeps these budgets offline — as defaults they stay killed). Numeric
 * claims are never tolerated at any budget.
 */
export const egressMissingTokenBudget = (): number =>
  Math.max(0, envInt('SENARS_EGRESS_MISSING_TOKEN_BUDGET', 0));

interface SearchEvidenceResult {
  title?: unknown;
  snippet?: unknown;
  url?: unknown;
}

const evidenceResultsOf = (value: unknown, depth = 0): SearchEvidenceResult[] | undefined => {
  if (depth > 3 || typeof value !== 'object' || value === null) return undefined;
  const record = value as Record<string, unknown>;
  if (Array.isArray(record.results)) return record.results as SearchEvidenceResult[];
  return evidenceResultsOf(record.content, depth + 1);
};

const jsonStringField = (raw: string, field: string): string[] =>
  [...raw.matchAll(new RegExp(`"${field}"\\s*:\\s*"((?:[^"\\\\]|\\\\.)*)"`, 'g'))].map((m) => {
    try {
      return JSON.parse(`"${m[1]}"`) as string;
    } catch {
      return m[1] ?? '';
    }
  });

const FLAT = (s: string): string => s.replace(/\s+/g, ' ').trim();

/**
 * Extractive fallback for gate-rejected narration with no derivations behind
 * it (S102/S103 live: bing:5 search in hand, correct krone narration
 * rejected at 0.60, user left with vacuous "No grounded derivations
 * available."). Renders structured search evidence verbatim — title, snippet,
 * url — so the user sees the sources the model consumed; plain-string or
 * non-search tool evidence never renders as an answer. Returns '' when no
 * search-shaped result is present (caller keeps the derivations message).
 */
export const verbalizeToolEvidence = (toolEvidence: readonly string[]): string => {
  const lines: string[] = [];
  for (const entry of toolEvidence) {
    const sep = entry.indexOf(': ');
    const raw = sep >= 0 ? entry.slice(sep + 2) : entry;
    let results: SearchEvidenceResult[] | undefined;
    try {
      results = evidenceResultsOf(JSON.parse(raw) as unknown);
    } catch {
      const snippets = jsonStringField(raw, 'snippet');
      const titles = jsonStringField(raw, 'title');
      const urls = jsonStringField(raw, 'url');
      results = snippets.map((snippet, i) => ({ title: titles[i], url: urls[i], snippet }));
    }
    for (const r of results ?? []) {
      const title = typeof r.title === 'string' ? FLAT(r.title) : '';
      const snippet = typeof r.snippet === 'string' ? FLAT(r.snippet) : '';
      const url = typeof r.url === 'string' ? FLAT(r.url) : '';
      if (!title && !snippet) continue;
      lines.push(`- ${[title, snippet].filter(Boolean).join(' — ')}${url ? ` (${url})` : ''}`);
      if (lines.length >= 5) break;
    }
    if (lines.length >= 5) break;
  }
  return lines.length > 0 ? `Tool evidence:\n${lines.join('\n')}` : '';
};

export const narrationEntailedBySupport = (
  narration: string,
  support: string,
  missingTokenBudget: number = egressMissingTokenBudget()
): boolean => {
  if (!support.trim()) return false;
  const supportTokens = new Set(
    (support.toLowerCase().match(/[a-z0-9]+/g) ?? []).map(canonicalToken)
  );
  const content = contentTokensOf(narration);
  if (content.length === 0) return false;
  // Numeric claims are always required present; topical absences reject;
  // generic discourse absences alone still credit (TODO21 area A), as do
  // stem variants of supported/discourse tokens (S110 adoption above).
  if (!content.filter((t) => /^\d+$/.test(t)).every((t) => supportTokens.has(t))) return false;
  const stemmedSupport = new Set([...supportTokens].map(stemToken));
  const absentClaims = new Set(
    content.filter(
      (t) =>
        !stemmedSupport.has(stemToken(t)) &&
        !CONTENT_DISCOURSE_TOKENS.has(t) &&
        !STEMMED_DISCOURSE_TOKENS.has(stemToken(t))
    )
  );
  return absentClaims.size <= Math.max(0, missingTokenBudget);
};

/** Fail-safe template verbalization when the egress gate rejects or abstains. */

const narrateStreaming = async (ctx: MacroContext): Promise<void> => {
  const { host, stimulus, state, stream, opts } = ctx;
  const tier = opts?.tier ?? host.narrateTier;
  const cortex = host.cortex;
  if (cortex) {
    const s =
      typeof cortex.synthesizeStream === 'function'
        ? cortex.synthesizeStream(
            {
              stimulus,
              context: state.context ?? EMPTY_CONTEXT,
              derivations: state.derivations,
              tools: motorTools(host),
              tier,
            },
            opts?.signal
          )
        : (async function* () {
            const res = await cortex.synthesize({
              stimulus,
              context: state.context ?? EMPTY_CONTEXT,
              derivations: state.derivations,
              tools: motorTools(host),
              tier,
            });
            yield { kind: 'text-delta', text: res.text } as ChatStreamEvent;
          })();
    const toolEvidence: string[] = [];
    state.narrativeText += await collectText(s, (evt) => {
      if (evt.kind === 'tool-result') {
        const raw =
          typeof evt.toolResult === 'string' ? evt.toolResult : JSON.stringify(evt.toolResult);
        // Support is what the model actually consumed: slice to the
        // ModelRunner tool-result cap, not an arbitrary 500 chars that
        // cut the answering evidence out from under the entailment check
        // (S102 live: bing:5 results in hand, krone past the slice →
        // correct narration fell back to "No grounded derivations").
        if (raw) toolEvidence.push(`${evt.toolName ?? 'tool'}: ${raw.slice(0, DEFAULT_MAX_TOOL_RESULT_CHARS)}`);
      }
      stream.push(evt);
    });
    if (!state.narrativeText) state.narrativeText = host.getLastResponse();
    else if (host.groundednessGate) {
      const support = [
        state.derivations.length > 0 ? verbalizeDerivations(state.derivations) : undefined,
        // Recalled context is support too: a narration answering from the
        // premise turn's own episodic record is entailed by that record.
        ...(state.context?.episodic ?? []).slice(-10).map((e) => contextEntryText(e)),
        ...(state.context?.semantic ?? []).slice(-10).map((e) => contextEntryText(e)),
        ...toolEvidence,
      ]
        .filter(Boolean)
        .join('\n');
      const verdict = egressVerdict(
        await host.groundednessGate(state.narrativeText, stimulus.correlationId, support || undefined)
      );
      state.egress = verdict;
      const entailed = narrationEntailedBySupport(state.narrativeText, support);
      if (!verdict.grounded && entailed) {
        state.egress = { ...verdict, grounded: true };
      }
      // Derivations-present discipline (TODO20 item 3 batch 5): a gate pass
      // alone does not deliver narration when grounded derivations exist to
      // prefer — the head passed rambling carrying tokens no support source
      // contains. Unentailed narration yields to the verbalization;
      // entailed narration (every content token in support) stands.
      const preferGrounded = state.derivations.length > 0 && !entailed;
      // Opt-in support surfacing (same flag as the pass verdict line): the
      // calibration corpus harvests this exact support string, so harvested
      // entailment evaluation measures the live rule, not a transcript subset.
      // The cap is the ModelRunner tool-result cap, not 1000: tool evidence
      // joins last, and a short cap cut the answering evidence out of
      // harvested rows while the live gate judged with it in hand (S104).
      const supportLine =
        opts?.surfaceEgressVerdict && support.trim()
          ? `\n[support: ${support.replace(/[\r\n]+/g, ' ').slice(0, DEFAULT_MAX_TOOL_RESULT_CHARS)}]`
          : '';
      if (!state.egress.grounded || preferGrounded) {
        const note = state.egress.grounded
          ? `[narration not entailed by cycle derivations — preferring grounded verbalization${verdict.score !== undefined ? ` (score ${verdict.score.toFixed(2)})` : ''}]`
          : `[egress gate rejected narration${verdict.score !== undefined ? ` (score ${verdict.score.toFixed(2)})` : ''} — falling back to grounded verbalization]`;
        if (!state.egress.grounded) {
          reportEgressRejection(host, stimulus.correlationId, verdict.score);
        }
        // Derivations stay the preferred fallback; with none behind the
        // turn, structured tool evidence (search results) is the grounded
        // verbalization — verbatim sources, gate unchanged (S104).
        state.narrativeText =
          state.derivations.length > 0
            ? verbalizeDerivations(state.derivations)
            : verbalizeToolEvidence(toolEvidence) || verbalizeDerivations(state.derivations);
        stream.push({
          kind: 'text-delta',
          text: `\n${note}${supportLine}\n${state.narrativeText}`,
        } as ChatStreamEvent);
      } else if (opts?.surfaceEgressVerdict) {
        // Opt-in verdict surfacing (TODO20 calibration corpus harvest): a
        // delivered turn names its gate score so battery transcripts carry
        // labelled pass examples, not just rejection scores.
        const score = verdict.score !== undefined ? verdict.score.toFixed(2) : 'n/a';
        const how = entailed && !verdict.grounded ? 'entailed by support, delivered' : 'delivered';
        stream.push({
          kind: 'text-delta',
          text: `\n[egress score ${score} — ${how}]${supportLine}\n`,
        } as ChatStreamEvent);
      }
    } else {
      host.memory.append({
        type: 'narrative',
        payload: state.narrativeText,
        correlationId: stimulus.correlationId,
      });
    }
  } else {
    const text = verbalizeDerivations(state.derivations);
    state.narrativeText = text;
    stream.push({ kind: 'text-delta', text } as ChatStreamEvent);
    for (const d of state.derivations) {
      host.memory.append({
        type: 'derivation',
        payload: d,
        correlationId: stimulus.correlationId,
      });
    }
  }
};

const consolidateMemory = async (ctx: MacroContext): Promise<void> => {
  const { host, stimulus, state } = ctx;
  if (host.episodicMemory && state.narrativeText) {
    await host.episodicMemory.log('response', state.narrativeText, {
      correlationId: stimulus.correlationId,
    });
  }
  if (host.episodicMemory && stimulus.source === 'chat') {
    await host.episodicMemory.log('input', stimulus.text, {
      correlationId: stimulus.correlationId,
    });
  }
};

const act = async (ctx: MacroContext): Promise<Array<{ command: string; result: ToolResult }>> => {
  const { host, stimulus, state } = ctx;
  const toolResults: Array<{ command: string; result: ToolResult }> = [];
  if (host.commandParser && state.narrativeText) {
    const commands = host.commandParser(state.narrativeText);
    for (const cmd of commands) {
      if (cmd.command === 'send') {
        host.setLastResponse(cmd.args[0] ?? '');
        continue;
      }

      const policyCheck = host.policy.checkCommand(cmd.command);
      if (!policyCheck.allowed) {
        const result: ToolResult = toolError(policyCheck.reason ?? 'Blocked by policy');
        toolResults.push({ command: cmd.command, result });
        continue;
      }

      const toolArgs: Record<string, unknown> = {
        args: cmd.args,
        raw: cmd.raw,
        command: cmd.command,
      };
      const result = await host.motor.execute(cmd.command, toolArgs, {
        chainId: stimulus.correlationId,
      });
      toolResults.push({ command: cmd.command, result });
      await host.log.append({
        engine: NAR_ORIGIN,
        type: 'tool.request',
        payload: {
          toolName: cmd.command,
          args: { args: cmd.args },
          timeoutMs: SHELL_TIMEOUT_MS,
        },
        correlationId: stimulus.correlationId,
        causationId: state.cid?.id ?? '',
      });
      await sweepEngines(
        host.engines,
        (engine) => engine.absorb?.(result),
        engineFault(host, 'absorb')
      );
    }
  }
  return toolResults;
};

const record = async (ctx: MacroContext): Promise<void> => {
  const { host, stimulus, state } = ctx;
  await host.memory.consolidate(state.cid?.id ?? '');
  for (const tr of state.toolResults) {
    host.memory.append({
      type: 'tool_result',
      payload: tr,
      correlationId: stimulus.correlationId,
    });
  }

  // Phase A (REFACTOR.todo2): drain the learning bags (decay + pressure-gated
  // induction/exemplar maintenance) each cycle — best-effort, never blocks.
  if (host.consolidateLearning && host.consolidation?.enabled !== false) {
    try {
      await host.consolidateLearning({ budget: host.consolidation?.budget });
    } catch {
      /* consolidation is best-effort; never blocks the cycle */
    }
  }

  if (host.traceGrader && state.narrativeText) {
    try {
      await host.traceGrader({
        narration: state.narrativeText,
        toolCalls: state.toolResults.map((tr) => ({
          command: tr.command,
          success: tr.result.success,
        })),
        correlationId: stimulus.correlationId,
        egress: state.egress,
      });
    } catch {
      /* grading is best-effort; never blocks the cycle */
    }
  }
};

const announce = (ctx: MacroContext): void => {
  const { host, stimulus, state } = ctx;
  for (const d of state.derivations) {
    host.emit(
      mintCognitiveEvent('derivation.made', {
        engine: NAR_ORIGIN,
        correlationId: stimulus.correlationId,
        payload: { rule: '', premises: [], conclusion: d.term },
      })
    );
  }
  for (const tr of state.toolResults) {
    host.emit(
      mintCognitiveEvent('skill.executed', {
        engine: NAR_ORIGIN,
        correlationId: stimulus.correlationId,
        payload: {
          skill: tr.command,
          args: [],
          result: tr.result.success ? 'success' : (tr.result.error ?? 'error'),
          durationMs: 0,
        },
      })
    );
  }
};

const perceivePhase: MacroPhase = async (ctx, next) => {
  perceive(ctx.host, ctx.stimulus);
  await next();
};

const recallPhase: MacroPhase = async (ctx, next) => {
  const { cid, context } = await recall(ctx.host, ctx.stimulus);
  ctx.state.cid = cid;
  ctx.state.context = context;
  await next();
};

const reasonPhase: MacroPhase = async (ctx, next) => {
  ctx.state.derivations = await reason(ctx.host, ctx.stimulus, ctx.state.context ?? EMPTY_CONTEXT);
  await next();
};

const narratePhase: MacroPhase = async (ctx, next) => {
  await narrateStreaming(ctx);
  await next();
};

const consolidatePhase: MacroPhase = async (ctx, next) => {
  await consolidateMemory(ctx);
  await next();
};

const actPhase: MacroPhase = async (ctx, next) => {
  ctx.state.toolResults = await act(ctx);
  await next();
};

const recordPhase: MacroPhase = async (ctx, next) => {
  await record(ctx);
  await next();
};

const announcePhase: MacroPhase = async (ctx, next) => {
  announce(ctx);
  await next();
};

export const DEFAULT_MACRO_PIPELINE: MacroPhase[] = [
  perceivePhase,
  recallPhase,
  reasonPhase,
  narratePhase,
  consolidatePhase,
  actPhase,
  recordPhase,
  announcePhase,
];

export const runCycle = async (
  host: CycleHost,
  stimulus: CognitiveStimulus,
  phases: readonly MacroPhase[] = host.macroPipeline ?? DEFAULT_MACRO_PIPELINE
): Promise<string> => {
  return drain(runCycleStream(host, stimulus, { pipeline: phases }));
};

export async function* runCycleStream(
  host: CycleHost,
  stimulus: CognitiveStimulus,
  opts?: {
    signal?: AbortSignal;
    tier?: LMTask;
    pipeline?: readonly MacroPhase[];
    surfaceEgressVerdict?: boolean;
  }
): AsyncGenerator<ChatStreamEvent, string> {
  host.setLastResponse('');
  const ctx = createMacroContext(host, stimulus, opts);
  const running = (async () => {
    try {
      await dispatch(opts?.pipeline ?? host.macroPipeline ?? DEFAULT_MACRO_PIPELINE, ctx);
    } finally {
      ctx.stream.close();
    }
  })();
  yield* ctx.stream;
  await running;
  return host.getLastResponse() || ctx.state.narrativeText;
}
