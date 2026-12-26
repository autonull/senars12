import type { AgentComponentOps } from '@senars/protocol/index';
import { WebSocket } from 'ws';
import type { ServerHandlerContext } from '../client/framework/protocol';
import type { BackendRegistry } from './backends/registry';
import { errorFrame } from './server-utils';

const opsOf = (ctx: ServerHandlerContext): AgentComponentOps | undefined =>
  (ctx as ServerHandlerContext & { backends?: BackendRegistry }).backends
    ?.active()
    ?.components?.();

const fail = (ctx: ServerHandlerContext, message: string): void => {
  if ((ctx.ws as WebSocket).readyState === WebSocket.OPEN) {
    (ctx.ws as WebSocket).send(JSON.stringify(errorFrame('not_available', message)));
  }
};

const send = (ctx: ServerHandlerContext, msg: unknown): void => {
  if ((ctx.ws as WebSocket).readyState === WebSocket.OPEN) {
    (ctx.ws as WebSocket).send(JSON.stringify(msg));
  }
};

export async function handleComponentsList(ctx: ServerHandlerContext): Promise<void> {
  const ops = opsOf(ctx);
  if (!ops) return fail(ctx, 'Components capability is unavailable');
  send(ctx, { type: 'components.listed', ...(await ops.list()) });
}

export async function handleComponentsRead(
  ctx: ServerHandlerContext,
  msg: { type: 'components.read'; id: string }
): Promise<void> {
  const ops = opsOf(ctx);
  if (!ops) return fail(ctx, 'Components capability is unavailable');
  const content = await ops.read(msg.id);
  if (content) send(ctx, { type: 'components.content', ...content });
}

export async function handleComponentsSetEnabled(
  ctx: ServerHandlerContext,
  msg: { type: 'components.setEnabled'; id: string; enabled: boolean }
): Promise<void> {
  const ops = opsOf(ctx);
  if (!ops) return fail(ctx, 'Components capability is unavailable');
  await ops.setEnabled(msg.id, msg.enabled);
  send(ctx, { type: 'components.listed', ...(await ops.list()) });
}

export async function handleComponentsDiff(
  ctx: ServerHandlerContext,
  msg: { type: 'components.diff'; id: string }
): Promise<void> {
  const ops = opsOf(ctx);
  if (!ops) return fail(ctx, 'Components capability is unavailable');
  const content = await ops.read(msg.id);
  if (content) send(ctx, { type: 'components.content', ...content });
}

export async function handleComponentsRollback(
  ctx: ServerHandlerContext,
  msg: { type: 'components.rollback'; id: string; version: number }
): Promise<void> {
  const ops = opsOf(ctx);
  if (!ops) return fail(ctx, 'Components capability is unavailable');
  await ops.rollback(msg.id, msg.version);
  send(ctx, { type: 'components.listed', ...(await ops.list()) });
  const content = await ops.read(msg.id);
  if (content) send(ctx, { type: 'components.content', ...content });
}

export async function handleAgentBootstrap(ctx: ServerHandlerContext): Promise<void> {
  const ops = opsOf(ctx);
  if (!ops?.bootstrap) return fail(ctx, 'Components capability is unavailable');
  const result = await ops.bootstrap();
  send(ctx, { type: 'components.listed', ...(await ops.list()) });
  send(ctx, { type: 'agent.bootstrapped', result });
}

export async function handleComponentsTest(
  ctx: ServerHandlerContext,
  msg: { type: 'components.test'; id: string; input?: Record<string, unknown> }
): Promise<void> {
  const ops = opsOf(ctx);
  if (!ops) return fail(ctx, 'Components capability is unavailable');
  const result = await ops.test(msg.id, msg.input ?? {});
  send(ctx, { type: 'components.testResult', id: msg.id, ...result });
}
