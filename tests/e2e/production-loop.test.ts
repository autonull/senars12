import { randomUUID } from 'node:crypto';
import type { CognitiveDelta, IncomingFromServer } from '@senars/agent';
import { createAgent } from '@senars/agent';
import { startAgentUI } from '@senars/ui/server';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { z } from 'zod';
import { waitFor } from './fixtures';

describe('Production loop: agent deltas reach the graph', () => {
  let server: Awaited<ReturnType<typeof startAgentUI>>;
  let agent: Awaited<ReturnType<typeof createAgent>>;
  let port: number;
  let ws: WebSocket;
  const received: IncomingFromServer[] = [];

  beforeAll(async () => {
    // Production composition (createAgent wires the NAR→cognitive bridge
    // emitter into the engine — hand-rolled Agent+NAREngine never emits
    // concept/derivation events, so no delta can ever follow a chat).
    agent = await createAgent();

    const ui = await startAgentUI(agent);
    server = ui;
    port = ui.address().port;

    await new Promise<void>((resolve, reject) => {
      ws = new WebSocket(`ws://localhost:${port}`);
      ws.on('open', () => {
        console.log('[TEST] WebSocket opened');
        resolve();
      });
      ws.on('error', (e) => {
        console.error('[TEST] WebSocket error:', e);
        reject(e);
      });
      ws.on('close', (code, reason) => {
        console.log('[TEST] WebSocket closed:', code, reason?.toString());
      });
      ws.on('message', (data: Buffer) => {
        try {
          const msg = JSON.parse(data.toString()) as IncomingFromServer;
          if (msg.type === 'cognitive.delta') {
            console.log('[TEST] Received:', msg.type, msg.seqId, msg.ops.length);
          } else {
            console.log('[TEST] Received:', msg.type);
          }
          received.push(msg);
        } catch {
          /* ignore */
        }
      });
    });

    console.log('[TEST] Waiting for initial cognitive.delta...');
    await waitFor(() => received.find((m) => m.type === 'cognitive.delta'));
    console.log('[TEST] Got initial cognitive.delta');
  }, 30000);

  afterAll(async () => {
    if (ws) ws.terminate();
    await server?.close();
    await agent?.stop();
  });

  it('emits cognitive.delta with probe terms', async () => {
    console.log('[TEST] it block started');
    console.log('[TEST] Sending chat message...');
    ws.send(
      JSON.stringify({ type: 'chat.user', content: '(cat-->animal).', messageId: randomUUID() })
    );
    console.log('[TEST] ws.send returned');

    const delta = await waitFor(
      () =>
        received.find(
          (d) => d.type === 'cognitive.delta' && d.ops.some((op) => op.action === 'add_node')
        ) as (IncomingFromServer & { type: 'cognitive.delta' }) | undefined
    );

    console.log('[TEST] Got cognitive.delta:', delta?.ops.length);
    expect(delta).toBeDefined();
    if (!delta) return;
    expect(delta.type).toBe('cognitive.delta');
    expect(delta.ops.some((op) => op.action === 'add_node')).toBe(true);
  }, 60000);
});
