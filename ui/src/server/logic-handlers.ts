import { WebSocket } from 'ws';
import type { LogicEngineId, LogicLimits } from '@senars/protocol/index';
import type { ServerHandlerContext } from '../client/framework/protocol';
import { logicService, type LogicRequest } from './logic-service';

const reply = (ctx: ServerHandlerContext, frame: unknown): void => {
  const ws = ctx.ws as WebSocket;
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(frame));
};

const run = async (ctx: ServerHandlerContext, request: LogicRequest): Promise<void> => {
  reply(ctx, await logicService.run(request));
};

export async function handleLogicEngines(ctx: ServerHandlerContext): Promise<void> {
  reply(ctx, { type: 'logic.enginesListed', engines: logicService.engines() });
}

export async function handleLogicProve(
  ctx: ServerHandlerContext,
  msg: {
    type: 'logic.prove';
    id?: string;
    engine?: LogicEngineId;
    program: string;
    goal: string;
    limits?: LogicLimits;
  }
): Promise<void> {
  await run(ctx, {
    operation: 'prove',
    ...(msg.id ? { id: msg.id } : {}),
    ...(msg.engine ? { engine: msg.engine } : {}),
    program: msg.program,
    goal: msg.goal,
    ...(msg.limits ? { limits: msg.limits } : {}),
  });
}

export async function handleLogicModel(
  ctx: ServerHandlerContext,
  msg: {
    type: 'logic.model';
    id?: string;
    engine?: LogicEngineId;
    formula: string;
    limits?: LogicLimits;
  }
): Promise<void> {
  await run(ctx, {
    operation: 'model',
    ...(msg.id ? { id: msg.id } : {}),
    ...(msg.engine ? { engine: msg.engine } : {}),
    formula: msg.formula,
    ...(msg.limits ? { limits: msg.limits } : {}),
  });
}

export async function handleLogicCounterexample(
  ctx: ServerHandlerContext,
  msg: {
    type: 'logic.counterexample';
    id?: string;
    engine?: LogicEngineId;
    formula: string;
    limits?: LogicLimits;
  }
): Promise<void> {
  await run(ctx, {
    operation: 'counterexample',
    ...(msg.id ? { id: msg.id } : {}),
    ...(msg.engine ? { engine: msg.engine } : {}),
    formula: msg.formula,
    ...(msg.limits ? { limits: msg.limits } : {}),
  });
}

export async function handleLogicCheck(
  ctx: ServerHandlerContext,
  msg: { type: 'logic.check'; id?: string; engine?: LogicEngineId; certificate: string }
): Promise<void> {
  await run(ctx, {
    operation: 'check',
    ...(msg.id ? { id: msg.id } : {}),
    ...(msg.engine ? { engine: msg.engine } : {}),
    certificate: msg.certificate,
  });
}

export async function handleLogicConvert(
  ctx: ServerHandlerContext,
  msg: {
    type: 'logic.convert';
    id?: string;
    engine?: LogicEngineId;
    input: string;
    to: 'json' | 'narsese' | 'prolog' | 'tptp';
  }
): Promise<void> {
  await run(ctx, {
    operation: 'convert',
    ...(msg.id ? { id: msg.id } : {}),
    ...(msg.engine ? { engine: msg.engine } : {}),
    input: msg.input,
    to: msg.to,
  });
}
