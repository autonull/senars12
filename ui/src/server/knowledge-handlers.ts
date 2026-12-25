import type {
  AgentContextOps,
  AgentKnowledgeOps,
  AgentMemoryOps,
} from '@senars/protocol/index';
import { WebSocket } from 'ws';
import type { ServerHandlerContext } from '../client/framework/protocol';
import type { BackendRegistry } from './backends/registry';
import { errorFrame } from './server-utils';

type Context = ServerHandlerContext & { backends?: BackendRegistry };
const active = (ctx: Context) => ctx.backends?.active();

const send = (ctx: Context, msg: unknown): void => {
  if ((ctx.ws as WebSocket).readyState === WebSocket.OPEN) {
    (ctx.ws as WebSocket).send(JSON.stringify(msg));
  }
};

const fail = (ctx: Context, capability: string): void => {
  if ((ctx.ws as WebSocket).readyState === WebSocket.OPEN) {
    (ctx.ws as WebSocket).send(
      JSON.stringify(errorFrame('not_available', `${capability} capability is unavailable`, { capability }))
    );
  }
};

const memoryOps = (ctx: Context): AgentMemoryOps | undefined => active(ctx)?.memory?.();
const contextOps = (ctx: Context): AgentContextOps | undefined => active(ctx)?.context?.();
const knowledgeOps = (ctx: Context): AgentKnowledgeOps | undefined => active(ctx)?.knowledge?.();

export async function handleMemoryList(ctx: ServerHandlerContext): Promise<void> {
  const context = ctx as Context;
  const ops = memoryOps(context);
  if (!ops) return fail(context, 'memory');
  send(context, { type: 'memory.listed', ...(await ops.list()) });
}

export async function handleMemoryRead(
  ctx: ServerHandlerContext,
  msg: { type: 'memory.read'; path: string }
): Promise<void> {
  const context = ctx as Context;
  const ops = memoryOps(context);
  if (!ops) return fail(context, 'memory');
  const content = await ops.read(msg.path);
  if (content !== undefined) send(context, { type: 'memory.content', path: msg.path, content });
}

export async function handleMemoryWrite(
  ctx: ServerHandlerContext,
  msg: { type: 'memory.write'; path: string; content: string }
): Promise<void> {
  const context = ctx as Context;
  const ops = memoryOps(context);
  if (!ops) return fail(context, 'memory');
  try {
    const file = await ops.write(msg.path, msg.content);
    send(context, { type: 'memory.written', path: file.path, chars: file.chars });
    send(context, { type: 'memory.listed', ...(await ops.list()) });
  } catch (error) {
    send(context, errorFrame('invalid_message', (error as Error).message, { path: msg.path }));
  }
}

export async function handleContextPreview(ctx: ServerHandlerContext): Promise<void> {
  const context = ctx as Context;
  const ops = contextOps(context);
  if (!ops) return fail(context, 'context');
  send(context, { type: 'context.previewed', ...(await ops.preview()) });
}

export async function handleKnowledgeContradictions(ctx: ServerHandlerContext): Promise<void> {
  const context = ctx as Context;
  const ops = knowledgeOps(context);
  if (!ops) return fail(context, 'knowledge');
  send(context, {
    type: 'knowledge.contradictionsListed',
    contradictions: await ops.contradictions(),
  });
}

export async function handleKnowledgeClaim(
  ctx: ServerHandlerContext,
  msg: { type: 'knowledge.claim'; term: string }
): Promise<void> {
  const context = ctx as Context;
  const ops = knowledgeOps(context);
  if (!ops) return fail(context, 'knowledge');
  const claim = await ops.claim(msg.term);
  if (claim) send(context, { type: 'knowledge.claimDetail', claim });
}
