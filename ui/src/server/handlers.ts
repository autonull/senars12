/**
 * Server message handlers — extracted from handler-registry.ts for the protocol registry.
 *
 * Each handler takes the context and message directly (not curried).
 */

import type { AdaptiveConfig } from '@senars/config/adaptive';
import type { Agent, LensSpec } from '@senars/core';
import type { AgentBackend } from '@senars/protocol/index';
import { makeId } from '@senars/util/id';
import { WebSocket } from 'ws';
import type { ServerHandlerContext } from '../client/framework/protocol';
import type { BackendRegistry } from './backends/registry';
import {
  aggregateChatResponse,
  applyConfigField,
  applyConfigUpdates,
  applyLmSwitch,
  broadcastCognitiveEvent,
  errorFrame,
  LM_PROVIDER_NAMES,
  mergeSpendSummaries,
  type NarLike,
  respondReasoning,
  runCycles,
  sendCycleState,
  sendLmStatus,
  sendNodeHistory,
  sendStateSnapshot,
  spendTerminations,
} from './server-utils';
import { sendAgentSnapshot } from './runs-handlers';
import type { UnifiedGraphProjection } from './UnifiedGraphProjection';

/** Type guard for WebSocket ready state. */
function isOpen(ws: WebSocket): boolean {
  return ws.readyState === WebSocket.OPEN;
}

function getNar(ctx: ServerHandlerContext): NarLike | undefined {
  return (ctx.nar as () => NarLike | undefined)();
}

function getProjection(ctx: ServerHandlerContext): UnifiedGraphProjection | undefined {
  return ctx.projection as UnifiedGraphProjection | undefined;
}

function getWss(ctx: ServerHandlerContext): { clients: Set<WebSocket> } {
  return ctx.wss as { clients: Set<WebSocket> };
}

function getActiveRun(ctx: ServerHandlerContext): { current: AbortController | undefined } {
  return ctx.activeRun as { current: AbortController | undefined };
}

function getBackends(ctx: ServerHandlerContext): BackendRegistry | undefined {
  return (ctx as ServerHandlerContext & { backends?: BackendRegistry }).backends;
}

function sendStatus(ctx: ServerHandlerContext, backend: AgentBackend): void {
  if (!isOpen(ctx.ws as WebSocket)) return;
  sendAgentSnapshot(ctx.ws as WebSocket, backend);
}

export async function handleChatUser(
  ctx: ServerHandlerContext,
  msg: { type: 'chat.user'; content: string; mode?: string; contexts?: string[] }
): Promise<void> {
  const backend = getBackends(ctx)?.active();
  if (backend?.chat && (backend.capabilities.engine === 'adaptive' || !ctx.agent)) {
    const response = await backend.chat(msg.content, (delta) => {
      if (isOpen(ctx.ws as WebSocket) && delta) {
        (ctx.ws as WebSocket).send(JSON.stringify({ type: 'chat.agent.stream', delta }));
      }
    });
    sendStatus(ctx, backend);
    if (isOpen(ctx.ws as WebSocket)) {
      (ctx.ws as WebSocket).send(
        JSON.stringify({ type: 'chat.agent.complete', messageId: makeId(), content: response })
      );
    }
    return;
  }
  if (!ctx.agent) return;
  const response = await aggregateChatResponse(
    ctx.agent as Agent,
    msg.content,
    ctx.ws as WebSocket
  );
  if (isOpen(ctx.ws as WebSocket)) {
    (ctx.ws as WebSocket).send(
      JSON.stringify({ type: 'chat.agent.complete', messageId: makeId(), content: response })
    );
  }
}

export function handleAgentSelect(
  ctx: ServerHandlerContext,
  msg: { type: 'agent.select'; id: string }
): void {
  const registry = getBackends(ctx);
  if (!registry) {
    if (isOpen(ctx.ws as WebSocket)) {
      (ctx.ws as WebSocket).send(
        JSON.stringify(errorFrame('not_available', 'Backend registry is unavailable'))
      );
    }
    return;
  }
  try {
    const backend = registry.select(msg.id);
    sendStatus(ctx, backend);
    const componentOps = backend.capabilities.supports.components ? backend.components?.() : undefined;
    if (componentOps) {
      void componentOps.list().then((listed) => {
        if (isOpen(ctx.ws as WebSocket)) {
          (ctx.ws as WebSocket).send(JSON.stringify({ type: 'components.listed', ...listed }));
        }
      });
    }
  } catch (error) {
    if (isOpen(ctx.ws as WebSocket)) {
      (ctx.ws as WebSocket).send(
        JSON.stringify(
          errorFrame('not_available', error instanceof Error ? error.message : String(error), {
            backend: msg.id,
          })
        )
      );
    }
  }
}

export function handleConfigSet(
  ctx: ServerHandlerContext,
  msg: { type: 'config.set'; key: string; value: unknown }
): void {
  const updates = applyConfigField(
    msg.key,
    msg.value,
    ctx.currentNarConfig.adaptive as AdaptiveConfig | undefined,
    ctx.currentNarConfig.lm as Record<string, unknown> | undefined
  );
  if (!updates) {
    if ((msg.key.startsWith('adaptive.') || msg.key.startsWith('lm.')) && isOpen(ctx.ws as WebSocket)) {
      (ctx.ws as WebSocket).send(
        JSON.stringify(errorFrame('invalid_message', `Invalid config value for ${msg.key}`, { key: msg.key }))
      );
    }
    return;
  }
  applyConfigUpdates(
    updates,
    () => getNar(ctx),
    ctx.currentNarConfig,
    () => {
      import('./server-utils').then(({ broadcastConfigSchema }) =>
        broadcastConfigSchema(getWss(ctx), ctx.currentNarConfig)
      );
    }
  );
}

export function handleSyncRequest(ctx: ServerHandlerContext, _msg: { type: 'sync.request' }): void {
  sendStateSnapshot(
    ctx.ws as WebSocket,
    getProjection(ctx),
    () => getNar(ctx),
    ctx.currentNarConfig
  );
}

export function handleLensSet(
  ctx: ServerHandlerContext,
  msg: { type: 'lens.set'; lens: string }
): void {
  getProjection(ctx)?.setLens(msg.lens);
}

export function handleFocusSet(
  ctx: ServerHandlerContext,
  msg: { type: 'focus.set'; term: string }
): void {
  getProjection(ctx)?.setFocus(msg.term);
}

export function handleObjectSet(
  ctx: ServerHandlerContext,
  msg: { type: 'object.set'; kind: 'node' | 'edge'; id: string; patch: Record<string, unknown> }
): void {
  getProjection(ctx)?.applyObjectPatch(msg.kind, msg.id, msg.patch);
}

export function handleLensDefine(
  ctx: ServerHandlerContext,
  msg: { type: 'lens.define'; lens: LensSpec }
): void {
  getProjection(ctx)?.defineLens(msg.lens);
}

export function handleNodeHistoryRequest(
  ctx: ServerHandlerContext,
  msg: { type: 'node.history.request'; term: string }
): void {
  sendNodeHistory(ctx.ws as WebSocket, msg.term, () => getNar(ctx));
}

export function handleLMStatusRequest(
  ctx: ServerHandlerContext,
  _msg: { type: 'lm.status.request' }
): void {
  sendLmStatus(ctx.ws as WebSocket, () => getNar(ctx), LM_PROVIDER_NAMES);
}

export function handleLMSwitch(
  ctx: ServerHandlerContext,
  msg: { type: 'lm.switch'; provider: string; model?: string }
): void {
  applyLmSwitch(ctx.ws as WebSocket, msg.provider, msg.model, () => getNar(ctx), LM_PROVIDER_NAMES);
}

/**
 * LM-backed completion of the client parser chain. Lazy-imports the formalizer
 * so a reasoner-only boot never loads the NL stack; a missing provider is an
 * honest refusal, not a silent hang.
 */
export async function handleParserTranslate(
  ctx: ServerHandlerContext,
  msg: { type: 'parser.translate'; requestId: string; text: string }
): Promise<void> {
  const ws = ctx.ws as WebSocket;
  const respond = (payload: {
    ok: boolean;
    provider?: string;
    rejection?: string;
    message?: string;
    candidates: Array<{
      narsese: string;
      taskType: 'belief' | 'question' | 'goal' | 'command';
      confidence?: number;
    }>;
  }): void => {
    if (!isOpen(ws)) return;
    ws.send(
      JSON.stringify({
        type: 'parser.translate.result',
        requestId: msg.requestId,
        ...payload,
      })
    );
  };

  const lm = getNar(ctx)?.getLMClient?.();
  if (!lm || lm.available === false) {
    respond({
      ok: false,
      rejection: 'No LM provider configured; use Narsese or a deterministic pattern.',
      candidates: [],
    });
    return;
  }

  try {
    const { createFormalizer } = await import('@senars/nl/formalizer');
    const interpretation = await createFormalizer(lm as never).nlToFormal(msg.text);
    respond({
      ok: interpretation.candidates.length > 0,
      provider: interpretation.provider,
      rejection: interpretation.rejection,
      candidates: interpretation.candidates.map((candidate) => ({
        narsese: candidate.narsese,
        taskType: candidate.taskType,
        confidence: candidate.confidence,
      })),
    });
  } catch (error) {
    respond({
      ok: false,
      rejection: error instanceof Error ? error.message : String(error),
      candidates: [],
    });
  }
}

export async function handleReasoningSubmit(
  ctx: ServerHandlerContext,
  msg: { type: 'reasoning.submit'; term: string; mode?: string; seqId?: number }
): Promise<void> {
  const engine = getNar(ctx);
  const mode = msg.mode ?? 'belief';
  const handler =
    mode === 'goal' ? engine?.goal : mode === 'question' ? engine?.question : engine?.believe;
  if (!engine || !handler) {
    respondReasoning(
      ctx.ws as WebSocket,
      false,
      `Engine cannot accept ${mode} statements`,
      msg.seqId
    );
    return;
  }
  await Promise.resolve(handler.call(engine, msg.term))
    .then(() => respondReasoning(ctx.ws as WebSocket, true, undefined, msg.seqId))
    .catch((e: unknown) =>
      respondReasoning(ctx.ws as WebSocket, false, (e as Error).message, msg.seqId)
    );
}

export async function handleReasoningAsk(
  ctx: ServerHandlerContext,
  msg: { type: 'reasoning.ask'; term: string; runs?: number; seqId?: number }
): Promise<void> {
  const engine = getNar(ctx);
  if (!engine?.question || !engine.run || !engine.askWithDerivation) {
    respondReasoning(ctx.ws as WebSocket, false, 'Engine cannot answer questions', msg.seqId);
    return;
  }
  const runs = msg.runs ?? ctx.ASK_RUN_CYCLES;
  (async () => {
    try {
      await engine.question?.(msg.term);
      await engine.run?.(runs, getActiveRun(ctx).current?.signal);
      const answer = await engine.askWithDerivation?.(msg.term);
      if (answer?.derivation) {
        const { makeId } = await import('@senars/util');
        broadcastCognitiveEvent(
          {
            type: 'derivation.record',
            timestamp: Date.now(),
            correlationId: makeId(),
            engine: 'nar',
            payload: answer.derivation.record,
          },
          getWss(ctx)
        );
      }
      respondReasoning(ctx.ws as WebSocket, true, undefined, msg.seqId, {
        answer: {
          answer: answer?.answer,
          frequency: answer?.truth?.f,
          confidence: answer?.truth?.c,
          hasDerivation: !!answer?.derivation,
        },
      });
    } catch (e: unknown) {
      respondReasoning(ctx.ws as WebSocket, false, (e as Error).message, msg.seqId);
    }
  })();
}

export function handleReasoningStep(
  ctx: ServerHandlerContext,
  msg: { type: 'reasoning.step'; seqId?: number }
): void {
  runCycles(
    ctx.ws as WebSocket,
    1,
    msg.seqId,
    () => getNar(ctx),
    getActiveRun(ctx),
    respondReasoning,
    spendTerminations,
    mergeSpendSummaries
  );
}

export function handleReasoningRun(
  ctx: ServerHandlerContext,
  msg: { type: 'reasoning.run'; seqId?: number }
): void {
  runCycles(
    ctx.ws as WebSocket,
    ctx.DEFAULT_RUN_CYCLES,
    msg.seqId,
    () => getNar(ctx),
    getActiveRun(ctx),
    respondReasoning,
    spendTerminations,
    mergeSpendSummaries
  );
}

export function handleReasoningAbort(
  ctx: ServerHandlerContext,
  msg: { type: 'reasoning.abort'; seqId?: number }
): void {
  getActiveRun(ctx).current?.abort();
  getActiveRun(ctx).current = undefined;
  respondReasoning(ctx.ws as WebSocket, true, undefined, msg.seqId);
}

export function handleReasoningRetract(
  ctx: ServerHandlerContext,
  msg: { type: 'reasoning.retract'; nodeId: string; seqId?: number }
): void {
  const removed = getNar(ctx)?.retract?.(msg.nodeId);
  respondReasoning(
    ctx.ws as WebSocket,
    !!removed,
    removed ? undefined : 'No such belief to retract',
    msg.seqId
  );
}

export async function handleReasoningRevise(
  ctx: ServerHandlerContext,
  msg: {
    type: 'reasoning.revise';
    nodeId: string;
    frequency: number;
    confidence: number;
    seqId?: number;
  }
): Promise<void> {
  const engine = getNar(ctx);
  if (!engine?.believe) {
    respondReasoning(ctx.ws as WebSocket, false, 'Engine cannot revise beliefs', msg.seqId);
    return;
  }
  await Promise.resolve(engine.believe(msg.nodeId, { f: msg.frequency, c: msg.confidence }))
    .then(() => respondReasoning(ctx.ws as WebSocket, true, undefined, msg.seqId))
    .catch((e: unknown) =>
      respondReasoning(ctx.ws as WebSocket, false, (e as Error).message, msg.seqId)
    );
}

export async function handleReasoningAddGoal(
  ctx: ServerHandlerContext,
  msg: { type: 'reasoning.add-goal'; term: string; seqId?: number }
): Promise<void> {
  const engine = getNar(ctx);
  if (!engine?.goal) {
    respondReasoning(ctx.ws as WebSocket, false, 'Engine cannot accept goals', msg.seqId);
    return;
  }
  await Promise.resolve(engine.goal(msg.term))
    .then(() => respondReasoning(ctx.ws as WebSocket, true, undefined, msg.seqId))
    .catch((e: unknown) =>
      respondReasoning(ctx.ws as WebSocket, false, (e as Error).message, msg.seqId)
    );
}

export function handleReasoningAdjustBudget(
  ctx: ServerHandlerContext,
  msg: { type: 'reasoning.adjust-budget'; budget: number; seqId?: number }
): void {
  const engine = getNar(ctx);
  if (!engine?.adjustCycleBudget) {
    respondReasoning(
      ctx.ws as WebSocket,
      false,
      'Engine cannot adjust the cycle budget',
      msg.seqId
    );
    return;
  }
  try {
    engine.adjustCycleBudget(msg.budget);
    respondReasoning(ctx.ws as WebSocket, true, undefined, msg.seqId);
  } catch (e: unknown) {
    respondReasoning(ctx.ws as WebSocket, false, (e as Error).message, msg.seqId);
  }
}

export function handleReasoningAdjustProvider(
  ctx: ServerHandlerContext,
  msg: { type: 'reasoning.adjust-provider'; provider: string; seqId?: number }
): void {
  const lm = getNar(ctx)?.getLMClient?.();
  if (!lm) {
    respondReasoning(ctx.ws as WebSocket, false, 'No LM provider runtime is configured', msg.seqId);
    return;
  }
  if (!LM_PROVIDER_NAMES.includes(msg.provider as (typeof LM_PROVIDER_NAMES)[number])) {
    respondReasoning(
      ctx.ws as WebSocket,
      false,
      `Unknown LM provider "${msg.provider}"`,
      msg.seqId
    );
    return;
  }
  if (!lm.selectProvider) {
    respondReasoning(
      ctx.ws as WebSocket,
      false,
      'The LM runtime cannot select a provider',
      msg.seqId
    );
    return;
  }
  lm.selectProvider(msg.provider);
  respondReasoning(ctx.ws as WebSocket, true, undefined, msg.seqId);
}

export async function handleCycleStep(
  ctx: ServerHandlerContext,
  _msg: { type: 'cycle.step'; seqId?: number }
): Promise<void> {
  const engine = getNar(ctx);
  if (!engine?.step) {
    respondReasoning(ctx.ws as WebSocket, false, 'Engine cannot step cycles', undefined);
    return;
  }
  await Promise.resolve(engine.step())
    .then(() => sendCycleState(ctx.ws as WebSocket, () => getNar(ctx)))
    .catch((e: unknown) =>
      respondReasoning(ctx.ws as WebSocket, false, (e as Error).message, undefined)
    );
}

export function handleCyclePause(
  ctx: ServerHandlerContext,
  _msg: { type: 'cycle.pause'; seqId?: number }
): void {
  getNar(ctx)?.pause?.();
  sendCycleState(ctx.ws as WebSocket, () => getNar(ctx));
}

export function handleCycleResume(
  ctx: ServerHandlerContext,
  _msg: { type: 'cycle.resume'; seqId?: number }
): void {
  getNar(ctx)?.resume?.();
  sendCycleState(ctx.ws as WebSocket, () => getNar(ctx));
}

export async function handleCycleRewind(
  ctx: ServerHandlerContext,
  msg: { type: 'cycle.rewind'; cycles?: number; seqId?: number }
): Promise<void> {
  const engine = getNar(ctx);
  if (!engine?.rewind) {
    respondReasoning(ctx.ws as WebSocket, false, 'Engine cannot rewind cycles', msg.seqId);
    return;
  }
  try {
    const report = (await engine.rewind(msg.cycles ?? 1)) as {
      from: number;
      restored: number;
      concepts: number;
      gaps: string[];
    };
    respondReasoning(
      ctx.ws as WebSocket,
      true,
      `rewound ${report.from} → ${report.restored} (${report.concepts} concepts); not restored: ${report.gaps.join('; ')}`,
      msg.seqId
    );
    sendCycleState(ctx.ws as WebSocket, () => getNar(ctx));
  } catch (e: unknown) {
    respondReasoning(ctx.ws as WebSocket, false, (e as Error).message, msg.seqId);
  }
}
