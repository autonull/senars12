import type { AgentBackend, AgentRunControlAction } from '@senars/protocol/index';
import { WebSocket } from 'ws';
import type { ServerHandlerContext } from '../client/framework/protocol';
import type { BackendRegistry } from './backends/registry';
import { errorFrame } from './server-utils';

const open = (ws: WebSocket): boolean => ws.readyState === WebSocket.OPEN;
const send = (ws: WebSocket, frame: unknown): void => {
  if (open(ws)) ws.send(JSON.stringify(frame));
};

export function getBackend(ctx: ServerHandlerContext): AgentBackend | undefined {
  return (ctx as ServerHandlerContext & { backends?: { active(): AgentBackend | undefined } }).backends?.active();
}

/** Push one consistent agent/runs/approvals snapshot to a client. */
export function sendAgentSnapshot(
  ws: WebSocket,
  backend: AgentBackend,
  registry?: BackendRegistry
): void {
  if (registry) send(ws, { type: 'agent.backends', backends: registry.descriptors() });
  send(ws, { type: 'agent.status', status: backend.status() });
  if (backend.capabilities.supports.adaptiveStatus) {
    send(ws, { type: 'agent.activity', entries: backend.activity() });
    send(ws, { type: 'agent.pending', pending: backend.pendingInput() });
  }
  if (backend.capabilities.supports.runs && backend.runs) {
    send(ws, { type: 'agent.runs', runs: backend.runs() });
  }
  const approvalOps = backend && backend.capabilities.supports.approvals ? backend.approvals?.() : undefined;
  if (approvalOps) {
    void approvalOps.list().then((approvals) => send(ws, { type: 'approvals.listed', approvals }));
  }
}

/** Broadcast snapshot to every client on backend state transitions. */
export function broadcastAgentSnapshot(
  wss: { clients: Set<WebSocket> },
  backend: AgentBackend,
  registry?: BackendRegistry
): void {
  for (const client of wss.clients) sendAgentSnapshot(client, backend, registry);
}

export async function handleAgentRunControl(
  ctx: ServerHandlerContext,
  msg: { type: 'agent.run.control'; id?: string; action: AgentRunControlAction; input?: string }
): Promise<void> {
  const backend = getBackend(ctx);
  if (!backend?.runControl) {
    send(ctx.ws as WebSocket, errorFrame('not_available', 'Run control is unavailable'));
    return;
  }
  try {
    await backend.runControl(msg.id, msg.action, msg.input);
    sendAgentSnapshot(ctx.ws as WebSocket, backend);
  } catch (error) {
    send(ctx.ws as WebSocket, errorFrame('internal', error instanceof Error ? error.message : String(error)));
  }
}

export async function handleApprovalsList(ctx: ServerHandlerContext): Promise<void> {
  const ops = getBackend(ctx)?.approvals?.();
  if (!ops) {
    send(ctx.ws as WebSocket, errorFrame('not_available', 'Approvals are unavailable'));
    return;
  }
  const approvals = await ops.list();
  send(ctx.ws as WebSocket, { type: 'approvals.listed', approvals });
}

export async function handleApprovalsResolve(
  ctx: ServerHandlerContext,
  msg: { type: 'approvals.resolve'; id: string; approved: boolean; reason?: string }
): Promise<void> {
  const backend = getBackend(ctx);
  const ops = backend?.approvals?.();
  if (!ops || !backend) {
    send(ctx.ws as WebSocket, errorFrame('not_available', 'Approvals are unavailable'));
    return;
  }
  const resolved = await ops.resolve(msg.id, msg.approved, msg.reason);
  if (!resolved) {
    send(ctx.ws as WebSocket, errorFrame('invalid_message', `Unknown approval '${msg.id}'`, { id: msg.id }));
    return;
  }
  send(ctx.ws as WebSocket, { type: 'approvals.resolved', id: msg.id, approved: msg.approved });
  sendAgentSnapshot(ctx.ws as WebSocket, backend);
}
