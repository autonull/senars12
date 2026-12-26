import type { AgentReplayOps } from '@senars/protocol/index';
import { WebSocket } from 'ws';
import type { ServerHandlerContext } from '../client/framework/protocol';
import type { BackendRegistry } from './backends/registry';
import { errorFrame } from './server-utils';

type Context = ServerHandlerContext & { backends?: BackendRegistry };

const send = (ctx: Context, msg: unknown): void => {
  if ((ctx.ws as WebSocket).readyState === WebSocket.OPEN) {
    (ctx.ws as WebSocket).send(JSON.stringify(msg));
  }
};

const fail = (ctx: Context, capability: string): void => {
  send(ctx, errorFrame('not_available', `${capability} capability is unavailable`, { capability }));
};

const replayOps = (ctx: Context): AgentReplayOps | undefined =>
  ctx.backends?.active()?.replay?.();

export async function handleAgentCheckpoints(ctx: ServerHandlerContext): Promise<void> {
  const context = ctx as Context;
  const ops = replayOps(context);
  if (!ops) return fail(context, 'replay');
  send(context, { type: 'agent.checkpointsListed', checkpoints: await ops.checkpoints() });
}

export async function handleAgentReplay(
  ctx: ServerHandlerContext,
  msg: { type: 'agent.replay'; checkpointId?: string; runId?: string }
): Promise<void> {
  const context = ctx as Context;
  const ops = replayOps(context);
  if (!ops) return fail(context, 'replay');
  send(context, {
    type: 'agent.replayed',
    ...(await ops.replay({ checkpointId: msg.checkpointId, runId: msg.runId })),
  });
}

export async function handleAgentCheckpointRestore(
  ctx: ServerHandlerContext,
  msg: { type: 'agent.checkpoint.restore'; checkpointId: string }
): Promise<void> {
  const context = ctx as Context;
  const ops = replayOps(context);
  if (!ops) return fail(context, 'replay');
  const ok = await ops.restore(msg.checkpointId);
  send(context, {
    type: 'agent.checkpoint.restored',
    checkpointId: msg.checkpointId,
    ok,
  });
  if (ok) send(context, { type: 'agent.checkpointsListed', checkpoints: await ops.checkpoints() });
}
