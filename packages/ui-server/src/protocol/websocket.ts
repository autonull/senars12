import { Hono } from 'hono';
import { WebSocket } from 'ws';
import { z } from 'zod';

const MessageSchema = z.object({
  type: z.string(),
  payload: z.unknown(),
  id: z.string().optional(),
  timestamp: z.number(),
});

type Message = z.infer<typeof MessageSchema>;

interface Client {
  ws: WebSocket;
  id: string;
  subscriptions: Set<string>;
}

export const websocket = new Hono();

const clients = new Map<string, Client>();

function generateId(): string {
  return Math.random().toString(36).substring(2, 15);
}

function broadcast(message: Message, exclude?: string): void {
  const data = JSON.stringify(message);
  clients.forEach((client, id) => {
    if (id !== exclude && client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(data);
    }
  });
}

function send(client: Client, message: Message): void {
  if (client.ws.readyState === WebSocket.OPEN) {
    client.ws.send(JSON.stringify(message));
  }
}

websocket.get('/ws', (c) => {
  const upgradeHeader = c.req.header('upgrade');
  if (upgradeHeader !== 'websocket') {
    return c.text('Expected WebSocket upgrade', 400);
  }

  const req = c.req.raw as unknown as { ws: WebSocket };
  const ws = req.ws;

  const clientId = generateId();
  const client: Client = {
    ws,
    id: clientId,
    subscriptions: new Set(),
  };

  clients.set(clientId, client);

  ws.on('message', (data: Buffer) => {
    try {
      const parsed = JSON.parse(data.toString());
      const message = MessageSchema.parse(parsed);
      handleMessage(client, message);
    } catch (error) {
      console.error('Invalid message:', error);
      send(client, {
        type: 'error',
        payload: { message: 'Invalid message format' },
        timestamp: Date.now(),
      });
    }
  });

  ws.on('close', () => {
    clients.delete(clientId);
    broadcast({ type: 'client:left', payload: { clientId }, timestamp: Date.now() });
  });

  ws.on('error', (error) => {
    console.error('WebSocket error:', error);
  });

  send(client, { type: 'welcome', payload: { clientId }, timestamp: Date.now() });
  broadcast({ type: 'client:joined', payload: { clientId }, timestamp: Date.now() }, clientId);

  // Return empty response for WebSocket upgrade (Hono handles upgrade automatically)
  return c.body(null, 101);
});

function handleMessage(client: Client, message: Message): void {
  switch (message.type) {
    case 'subscribe': {
      const topic = String(message.payload);
      client.subscriptions.add(topic);
      send(client, {
        type: 'subscribed',
        payload: { topic },
        id: message.id,
        timestamp: Date.now(),
      });
      break;
    }
    case 'unsubscribe': {
      const topic = String(message.payload);
      client.subscriptions.delete(topic);
      send(client, {
        type: 'unsubscribed',
        payload: { topic },
        id: message.id,
        timestamp: Date.now(),
      });
      break;
    }
    case 'ping': {
      send(client, { type: 'pong', payload: {}, id: message.id, timestamp: Date.now() });
      break;
    }
    default: {
      broadcast(message, client.id);
      break;
    }
  }
}

export function broadcastToTopic(topic: string, message: Message): void {
  clients.forEach((client) => {
    if (client.subscriptions.has(topic) && client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(JSON.stringify(message));
    }
  });
}

export function getClientCount(): number {
  return clients.size;
}

export { type Message, MessageSchema };
