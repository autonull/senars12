import { WebSocket } from 'ws';
import type { OracleEngineId, OracleLimits } from '@senars/protocol/index';
import type { ServerHandlerContext } from '../client/framework/protocol';
import { oracleService, type OracleRequest } from './oracle-service';

const reply = (ctx: ServerHandlerContext, frame: unknown): void => {
  const ws = ctx.ws as WebSocket;
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(frame));
};

export async function handleOracleEngines(ctx: ServerHandlerContext): Promise<void> {
  const catalog = await oracleService.engines();
  reply(ctx, { type: 'oracle.enginesListed', ...catalog });
}

export async function handleOracleRun(
  ctx: ServerHandlerContext,
  msg: {
    type: 'oracle.run';
    id?: string;
    engine: OracleEngineId;
    input?: string;
    query?: string;
    limits?: OracleLimits;
  }
): Promise<void> {
  const request: OracleRequest = {
    ...(msg.id ? { id: msg.id } : {}),
    engine: msg.engine,
    input: msg.input ?? '',
    ...(msg.query !== undefined ? { query: msg.query } : {}),
    ...(msg.limits ? { limits: msg.limits } : {}),
  };
  reply(ctx, await oracleService.run(request));
}
