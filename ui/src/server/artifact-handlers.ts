import type { AgentArtifactOps, AgentShareOps } from '@senars/protocol/index';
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

const artifactOps = (ctx: Context): AgentArtifactOps | undefined =>
  ctx.backends?.active()?.artifacts?.();
const shareOps = (ctx: Context): AgentShareOps | undefined =>
  ctx.backends?.active()?.share?.();

export async function handleArtifactsList(ctx: ServerHandlerContext): Promise<void> {
  const context = ctx as Context;
  const ops = artifactOps(context);
  if (!ops) return fail(context, 'artifacts');
  send(context, { type: 'artifacts.listed', artifacts: await ops.list() });
}

export async function handleArtifactsRead(
  ctx: ServerHandlerContext,
  msg: { type: 'artifacts.read'; id: string }
): Promise<void> {
  const context = ctx as Context;
  const ops = artifactOps(context);
  if (!ops) return fail(context, 'artifacts');
  const artifact = await ops.read(msg.id);
  if (artifact) send(context, { type: 'artifacts.content', ...artifact });
  else send(context, errorFrame('invalid_message', `Unknown artifact '${msg.id}'`, { id: msg.id }));
}

export async function handleArtifactsExport(
  ctx: ServerHandlerContext,
  msg: { type: 'artifacts.export'; format: 'markdown' | 'mermaid' | 'narsese' | 'text'; title?: string }
): Promise<void> {
  const context = ctx as Context;
  const ops = artifactOps(context);
  if (!ops) return fail(context, 'artifacts');
  send(context, { type: 'artifacts.exported', ...(await ops.export(msg.format, msg.title)) });
}

export async function handleShareCreate(
  ctx: ServerHandlerContext,
  msg: { type: 'share.create'; title?: string; focus?: string }
): Promise<void> {
  const context = ctx as Context;
  const ops = shareOps(context);
  if (!ops) return fail(context, 'share');
  send(context, { type: 'share.created', ...(await ops.create(msg)) });
}
