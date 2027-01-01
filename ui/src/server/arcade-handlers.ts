import { WebSocket } from 'ws';
import type { ArcadeRunRequest } from '@senars/protocol/index';
import type { ServerHandlerContext } from '../client/framework/protocol';
import { arcadeService } from './arcade-service';

const reply = (ctx: ServerHandlerContext, frame: unknown): void => {
  const ws = ctx.ws as WebSocket;
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(frame));
};

export async function handleArcadeCatalog(ctx: ServerHandlerContext): Promise<void> {
  reply(ctx, { type: 'arcade.catalogListed', ...arcadeService.catalog() });
}

export async function handleArcadeRun(
  ctx: ServerHandlerContext,
  msg: ArcadeRunRequest
): Promise<void> {
  reply(ctx, await arcadeService.run(msg));
}
