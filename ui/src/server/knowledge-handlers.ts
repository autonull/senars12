import type {
  AgentContextOps,
  AgentKnowledgeOps,
  AgentMemoryOps,
  KnowledgeMettaStatus,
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
      JSON.stringify(
        errorFrame('not_available', `${capability} capability is unavailable`, { capability })
      )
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

export async function handleKnowledgeClaims(ctx: ServerHandlerContext): Promise<void> {
  const context = ctx as Context;
  const ops = knowledgeOps(context);
  if (!ops?.claims) return fail(context, 'knowledge');
  send(context, { type: 'knowledge.claimsListed', claims: await ops.claims() });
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

const refreshClaim = async (
  context: Context,
  ops: AgentKnowledgeOps,
  term: string
): Promise<void> => {
  if (ops.claims) send(context, { type: 'knowledge.claimsListed', claims: await ops.claims() });
  send(context, {
    type: 'knowledge.contradictionsListed',
    contradictions: await ops.contradictions(),
  });
  const claim = await ops.claim(term);
  if (claim) send(context, { type: 'knowledge.claimDetail', claim });
};

export async function handleKnowledgeAct(
  ctx: ServerHandlerContext,
  msg: {
    type: 'knowledge.act';
    term: string;
    action: 'ask' | 'revise' | 'retract' | 'promote';
    frequency?: number;
    confidence?: number;
  }
): Promise<void> {
  const context = ctx as Context;
  const ops = knowledgeOps(context);
  if (!ops?.act) return fail(context, 'knowledge');
  const entry = await ops.act(msg.term, msg.action, {
    frequency: msg.frequency,
    confidence: msg.confidence,
  });
  send(context, { type: 'knowledge.acted', entry });
  if (ops.audit) send(context, { type: 'knowledge.audited', entries: await ops.audit() });
  await refreshClaim(context, ops, msg.term);
}

export async function handleKnowledgeAudit(ctx: ServerHandlerContext): Promise<void> {
  const context = ctx as Context;
  const ops = knowledgeOps(context);
  if (!ops?.audit) return fail(context, 'knowledge');
  send(context, { type: 'knowledge.audited', entries: await ops.audit() });
}

export async function handleKnowledgeMettaQuery(
  ctx: ServerHandlerContext,
  msg: {
    type: 'knowledge.metta.query';
    query: string;
    mode?: 'auto' | 'filter' | 'eval' | 'define' | 'reset';
    space?: string;
  }
): Promise<void> {
  const context = ctx as Context;
  const ops = knowledgeOps(context);
  if (!ops?.metta) {
    send(context, {
      type: 'knowledge.mettaResult',
      query: msg.query,
      atoms: [],
      error: 'MeTTa is unavailable for the active backend.',
      mode: msg.mode ?? 'auto',
      format: 'error',
      unavailable: true,
    });
    return;
  }
  send(context, {
    type: 'knowledge.mettaResult',
    ...(await ops.metta(msg.query, {
      mode: msg.mode ?? 'auto',
      ...(msg.space !== undefined ? { space: msg.space } : {}),
    })),
  });
  if ((msg.mode === 'define' || msg.mode === 'reset') && ops.mettaStatus) {
    send(context, { type: 'knowledge.mettaStatus', status: await ops.mettaStatus() });
  }
}

const unavailableMettaStatus = (reason: string): KnowledgeMettaStatus => ({
  availability: { available: false, reason },
  engine: { id: 'engine.metta', provider: '@senars/metta', status: 'unavailable', reason },
  spaces: [],
  operations: [
    { id: 'filter', availability: { available: false, reason } },
    { id: 'eval', availability: { available: false, reason }, stateless: true },
    { id: 'define', availability: { available: false, reason }, stateless: true },
    { id: 'rewrite', availability: { available: false, reason }, stateless: true },
  ],
  rules: [],
  maxAtoms: 100,
});

export async function handleKnowledgeMettaStatus(ctx: ServerHandlerContext): Promise<void> {
  const context = ctx as Context;
  const ops = knowledgeOps(context);
  const status = ops?.mettaStatus
    ? await ops.mettaStatus()
    : unavailableMettaStatus('MeTTa inspection is unavailable for the active backend.');
  send(context, { type: 'knowledge.mettaStatus', status });
}

export async function handleKnowledgeUndo(
  ctx: ServerHandlerContext,
  msg: { type: 'knowledge.undo'; id: string }
): Promise<void> {
  const context = ctx as Context;
  const ops = knowledgeOps(context);
  if (!ops?.undo || !ops.audit) return fail(context, 'knowledge');
  const result = await ops.undo(msg.id);
  const entries = await ops.audit();
  const entry = entries.find((e) => e.id === msg.id);
  send(context, { type: 'knowledge.undone', id: msg.id, ok: result.ok, detail: result.detail });
  send(context, { type: 'knowledge.audited', entries });
  if (entry) await refreshClaim(context, ops, entry.term);
}

export async function handleKnowledgeRedo(
  ctx: ServerHandlerContext,
  msg: { type: 'knowledge.redo'; id: string }
): Promise<void> {
  const context = ctx as Context;
  const ops = knowledgeOps(context);
  if (!ops?.redo || !ops.audit) return fail(context, 'knowledge');
  const result = await ops.redo(msg.id);
  const entries = await ops.audit();
  const entry = entries.find((e) => e.id === msg.id);
  send(context, { type: 'knowledge.redone', id: msg.id, ok: result.ok, detail: result.detail });
  send(context, { type: 'knowledge.audited', entries });
  if (entry) await refreshClaim(context, ops, entry.term);
}
