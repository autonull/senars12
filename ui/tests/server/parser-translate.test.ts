import { describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import type { ServerHandlerContext } from '../../src/client/framework/protocol';
import { handleParserTranslate } from '../../src/server/handlers';
import { getServerProtocolCatalog } from '../../src/server/protocol-server';

const frames = () => {
  const sent: Array<Record<string, unknown>> = [];
  const ws = {
    readyState: WebSocket.OPEN,
    send: (data: string) => sent.push(JSON.parse(data) as Record<string, unknown>),
  } as unknown as WebSocket;
  return { sent, ws };
};

describe('parser.translate server handler', () => {
  it('is registered in the server protocol catalog', () => {
    expect(getServerProtocolCatalog().has('parser.translate')).toBe(true);
  });

  it('refuses honestly when no LM provider is configured', async () => {
    const { sent, ws } = frames();
    const ctx = {
      ws,
      nar: () => ({}),
    } as unknown as ServerHandlerContext;
    await handleParserTranslate(ctx, {
      type: 'parser.translate',
      requestId: 'req-1',
      text: 'robins are birds',
    });
    expect(sent).toEqual([
      {
        type: 'parser.translate.result',
        requestId: 'req-1',
        ok: false,
        rejection: 'No LM provider configured; use Narsese or a deterministic pattern.',
        candidates: [],
      },
    ]);
  });
});
