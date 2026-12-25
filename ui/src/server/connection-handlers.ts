import type { ComponentRecordFrame, ConnectionStatusFrame } from '@senars/protocol/index';
import { WebSocket } from 'ws';
import type { ServerHandlerContext } from '../client/framework/protocol';
import type { BackendRegistry } from './backends/registry';
import { errorFrame } from './server-utils';

interface ConnectionLike {
  readonly id: string;
  readonly name: string;
  readonly type: string;
  readonly state: ConnectionStatusFrame['state'];
  getStatus(): { state: ConnectionStatusFrame['state']; messageCount: number; errorCount: number };
}

interface ConnectionManagerLike {
  getConnections(): ReadonlyMap<string, ConnectionLike>;
  getConnection(id: string): ConnectionLike | undefined;
  enableConnection(id: string): Promise<void>;
  disableConnection(id: string): Promise<void>;
}

type Context = ServerHandlerContext & {
  backends?: BackendRegistry;
  connections?: ConnectionManagerLike;
};

const managerOf = (ctx: Context): ConnectionManagerLike | undefined => ctx.connections;

const channelOpsOf = (ctx: Context) => ctx.backends?.active()?.components?.();

const hasCapability = (ctx: Context): boolean =>
  !!managerOf(ctx) || !!ctx.backends?.active()?.capabilities?.supports?.channels;

const statusOf = (connection: ConnectionLike): ConnectionStatusFrame => {
  const status = connection.getStatus();
  return {
    id: connection.id,
    name: connection.name,
    type: connection.type,
    state: status.state,
    enabled: status.state !== 'disconnected' && status.state !== 'idle',
    messageCount: status.messageCount,
    errorCount: status.errorCount,
    error: status.state === 'error' ? 'Connection in error state' : undefined,
  };
};

const send = (ctx: Context, msg: unknown): void => {
  if ((ctx.ws as WebSocket).readyState === WebSocket.OPEN) {
    (ctx.ws as WebSocket).send(JSON.stringify(msg));
  }
};

const fail = (ctx: Context, message: string): void => {
  if ((ctx.ws as WebSocket).readyState === WebSocket.OPEN) {
    (ctx.ws as WebSocket).send(JSON.stringify(errorFrame('not_available', message)));
  }
};

async function sendListed(ctx: Context): Promise<void> {
  const manager = managerOf(ctx);
  const connections = manager
    ? [...manager.getConnections().values()].map(statusOf)
    : [];
  let channels: ComponentRecordFrame[] = [];
  try {
    const listed = await channelOpsOf(ctx)?.list();
    channels = (listed?.components ?? []).filter((c) => c.role === 'channels');
  } catch {
    channels = [];
  }
  send(ctx, { type: 'connections.listed', connections, channels });
}

export async function handleConnectionsList(ctx: ServerHandlerContext): Promise<void> {
  const context = ctx as Context;
  if (!hasCapability(context)) return fail(context, 'Connections capability is unavailable');
  await sendListed(context);
}

export async function handleConnectionsConfigure(
  ctx: ServerHandlerContext,
  msg: { type: 'connections.configure'; id: string; enabled: boolean }
): Promise<void> {
  const context = ctx as Context;
  if (!hasCapability(context)) return fail(context, 'Connections capability is unavailable');
  const manager = managerOf(context);
  if (manager?.getConnection(msg.id)) {
    if (msg.enabled) await manager.enableConnection(msg.id);
    else await manager.disableConnection(msg.id);
  } else if (msg.id.startsWith('channels/')) {
    await channelOpsOf(context)?.setEnabled(msg.id, msg.enabled);
  } else {
    return fail(context, `Unknown connection '${msg.id}'`);
  }
  await sendListed(context);
}
