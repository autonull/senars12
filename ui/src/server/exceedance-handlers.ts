import { WebSocket } from 'ws';
import type { ServerHandlerContext } from '../client/framework/protocol';
import { getBackend, sendAgentSnapshot } from './runs-handlers';
import { errorFrame } from './server-utils';

const reply = (ctx: ServerHandlerContext, frame: unknown): void => {
  const ws = ctx.ws as WebSocket;
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(frame));
};

const ops = (ctx: ServerHandlerContext, capability: 'learning' | 'delegation' | 'cognition' | 'governance' | 'selfMod') => {
  const backend = getBackend(ctx);
  return backend?.capabilities.supports[capability] ? backend.exceedance?.() : undefined;
};

const guard = async (
  ctx: ServerHandlerContext,
  capability: 'learning' | 'delegation' | 'cognition' | 'governance' | 'selfMod',
  action: (exceedance: NonNullable<ReturnType<typeof ops>>) => Promise<void>
): Promise<void> => {
  const exceedance = ops(ctx, capability);
  if (!exceedance) {
    reply(ctx, errorFrame('not_available', `${capability} capability is unavailable`));
    return;
  }
  try {
    await action(exceedance);
  } catch (error) {
    reply(ctx, errorFrame('invalid_message', error instanceof Error ? error.message : String(error)));
  }
};

export async function handleLearningFeedback(
  ctx: ServerHandlerContext,
  msg: { runId?: string; rating: 'up' | 'down'; note?: string }
): Promise<void> {
  await guard(ctx, 'learning', async (exceedance) => {
    const result = await exceedance.learning.feedback(msg);
    reply(ctx, { type: 'learning.feedbackRecorded', ...result });
  });
}

export async function handleLearningProposals(ctx: ServerHandlerContext): Promise<void> {
  await guard(ctx, 'learning', async (exceedance) => {
    reply(ctx, { type: 'learning.proposalsListed', ...(await exceedance.learning.proposals()) });
  });
}

export async function handleLearningDecide(
  ctx: ServerHandlerContext,
  msg: { id: string; decision: 'apply' | 'reject' }
): Promise<void> {
  await guard(ctx, 'learning', async (exceedance) => {
    const proposal = await exceedance.learning.decide(msg.id, msg.decision);
    reply(ctx, { type: 'learning.decided', proposal });
  });
}

export async function handleDelegationRoles(ctx: ServerHandlerContext): Promise<void> {
  await guard(ctx, 'delegation', async (exceedance) => {
    reply(ctx, { type: 'delegation.rolesListed', roles: exceedance.delegation.roles() });
  });
}

export async function handleDelegationList(ctx: ServerHandlerContext): Promise<void> {
  await guard(ctx, 'delegation', async (exceedance) => {
    reply(ctx, { type: 'delegation.listed', delegations: exceedance.delegation.list() });
  });
}

export async function handleDelegationDispatch(
  ctx: ServerHandlerContext,
  msg: { parentId?: string; role: 'researcher' | 'critic' | 'executor'; task: string }
): Promise<void> {
  await guard(ctx, 'delegation', async (exceedance) => {
    const plan = await exceedance.delegation.dispatch(msg);
    reply(ctx, { type: 'delegation.dispatched', plan });
    const backend = getBackend(ctx);
    if (backend) sendAgentSnapshot(ctx.ws as WebSocket, backend);
  });
}

export async function handleCognitionMettaEval(
  ctx: ServerHandlerContext,
  msg: { query: string }
): Promise<void> {
  await guard(ctx, 'cognition', async (exceedance) => {
    reply(ctx, { type: 'cognition.mettaEvaluated', ...(await exceedance.cognition.evalMetta(msg.query)) });
  });
}

export async function handleCognitionNalTransform(
  ctx: ServerHandlerContext,
  msg: { premises: string[]; rule?: 'deduce' | 'revise' }
): Promise<void> {
  await guard(ctx, 'cognition', async (exceedance) => {
    const result = await exceedance.cognition.transformNal(msg.premises, msg.rule);
    reply(ctx, { type: 'cognition.nalTransformed', result });
  });
}

export async function handleGovernanceBudget(
  ctx: ServerHandlerContext,
  msg: { runId?: string }
): Promise<void> {
  await guard(ctx, 'governance', async (exceedance) => {
    reply(ctx, { type: 'governance.budgeted', ...(await exceedance.governance.budget(msg.runId)) });
  });
}

export async function handleGovernanceDecisions(ctx: ServerHandlerContext): Promise<void> {
  await guard(ctx, 'governance', async (exceedance) => {
    reply(ctx, { type: 'governance.decisionsListed', decisions: await exceedance.governance.decisions() });
  });
}

export async function handleSelfModPropose(
  ctx: ServerHandlerContext,
  msg: { patch: { file: string; contents: string }; rationale?: string }
): Promise<void> {
  await guard(ctx, 'selfMod', async (exceedance) => {
    const proposal = await exceedance.selfMod.propose({
      ...msg.patch,
      ...(msg.rationale ? { rationale: msg.rationale } : {}),
    });
    reply(ctx, { type: 'selfmod.proposed', proposal });
    const backend = getBackend(ctx);
    if (backend) sendAgentSnapshot(ctx.ws as WebSocket, backend);
  });
}

export async function handleSelfModStatus(ctx: ServerHandlerContext): Promise<void> {
  await guard(ctx, 'selfMod', async (exceedance) => {
    reply(ctx, { type: 'selfmod.statusListed', ...exceedance.selfMod.status() });
  });
}
