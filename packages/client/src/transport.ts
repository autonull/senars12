import type { Transport, ClientConfig, ChatMessage, ChatChunk, ToolCall, ToolResult } from './types';
import { WebSocket } from 'ws';

export class WebSocketTransport implements Transport {
  private ws?: WebSocket;
  private url: string;
  private messageQueue: unknown[] = [];
  private resolvers: ((value: unknown) => void)[] = [];
  private connected = false;
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 5;
  private reconnectDelay = 1000;

  constructor(private config: ClientConfig) {
    this.url = config.url.replace('http://', 'ws://').replace('https://', 'wss://') + '/v1/ws';
  }

  async connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(this.url, {
        headers: { 'Authorization': `Bearer ${this.config.apiKey}` }
      } as any);

      this.ws.onopen = () => {
        this.connected = true;
        this.reconnectAttempts = 0;
        this.flushQueue();
        resolve();
      };

      this.ws.onerror = (err) => {
        if (!this.connected) {
          reject(err);
        }
      };

      this.ws.onclose = () => {
        this.connected = false;
        this.attemptReconnect();
      };

      this.ws.onmessage = (event) => {
        const data = JSON.parse(event.data.toString());
        if (this.resolvers.length > 0) {
          const resolve = this.resolvers.shift()!;
          resolve(data);
        }
      };
    });
  }

  private attemptReconnect(): void {
    if (this.reconnectAttempts >= this.maxReconnectAttempts) return;
    this.reconnectAttempts++;
    setTimeout(() => this.connect(), this.reconnectDelay * this.reconnectAttempts);
  }

  private flushQueue(): void {
    while (this.messageQueue.length > 0 && this.ws?.readyState === WebSocket.OPEN) {
      const msg = this.messageQueue.shift()!;
      this.ws.send(JSON.stringify(msg));
    }
  }

  async send(message: unknown): Promise<void> {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(message));
    } else {
      this.messageQueue.push(message);
    }
  }

  async *receive(): AsyncIterable<unknown> {
    while (this.connected) {
      yield new Promise((resolve) => this.resolvers.push(resolve));
    }
  }

  isConnected(): boolean {
    return this.connected && this.ws?.readyState === WebSocket.OPEN;
  }

  async disconnect(): Promise<void> {
    this.ws?.close();
    this.connected = false;
  }
}

export class HttpTransport implements Transport {
  private baseUrl: string;
  private apiKey: string;
  private controller?: AbortController;

  constructor(config: ClientConfig) {
    this.baseUrl = config.url.replace(/\/$/, '') + '/v1';
    this.apiKey = config.apiKey;
  }

  async connect(): Promise<void> {
    this.controller = new AbortController();
  }

  async send(message: unknown): Promise<void> {
    const res = await fetch(`${this.baseUrl}/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${this.apiKey}`
      },
      body: JSON.stringify(message),
      signal: this.controller?.signal
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}: ${await res.text()}`);
  }

  async *receive(): AsyncIterable<unknown> {
    const res = await fetch(`${this.baseUrl}/chat/stream`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${this.apiKey}`
      },
      body: JSON.stringify({ stream: true }),
      signal: this.controller?.signal
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}: ${await res.text()}`);

    const reader = res.body?.getReader();
    if (!reader) return;

    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';
      for (const line of lines) {
        if (line.startsWith('data: ')) {
          yield JSON.parse(line.slice(6));
        }
      }
    }
  }

  isConnected(): boolean {
    return !!this.controller && !this.controller.signal.aborted;
  }

  async disconnect(): Promise<void> {
    this.controller?.abort();
  }
}

export class TransportManager implements Transport {
  private wsTransport: WebSocketTransport;
  private httpTransport: HttpTransport;
  private activeTransport: Transport;
  private config: ClientConfig;

  constructor(config: ClientConfig) {
    this.config = config;
    this.wsTransport = new WebSocketTransport(config);
    this.httpTransport = new HttpTransport(config);
    this.activeTransport = this.httpTransport;
  }

  async connect(): Promise<void> {
    try {
      await this.wsTransport.connect();
      this.activeTransport = this.wsTransport;
    } catch {
      await this.httpTransport.connect();
      this.activeTransport = this.httpTransport;
    }
  }

  async send(message: unknown): Promise<void> {
    return this.activeTransport.send(message);
  }

  async *receive(): AsyncIterable<unknown> {
    yield* this.activeTransport.receive();
  }

  isConnected(): boolean {
    return this.activeTransport.isConnected();
  }

  async disconnect(): Promise<void> {
    await Promise.all([
      this.wsTransport.disconnect(),
      this.httpTransport.disconnect()
    ]);
  }
}

export async function* chatStream(
  transport: Transport,
  messages: ChatMessage[]
): AsyncIterable<ChatChunk> {
  await transport.send({ type: 'chat', messages });

  for await (const chunk of transport.receive()) {
    const data = chunk as ChatChunk;
    yield data;
    if (data.type === 'done' || data.type === 'error') break;
  }
}

export async function toolCall(
  transport: Transport,
  name: string,
  args: Record<string, unknown>
): Promise<ToolResult> {
  const id = crypto.randomUUID();
  await transport.send({ type: 'tool_call', id, name, args });

  for await (const chunk of transport.receive()) {
    const data = chunk as ChatChunk;
    if (data.type === 'tool_result' && data.toolResult?.toolCallId === id) {
      return data.toolResult;
    }
    if (data.type === 'error') throw new Error(data.error);
  }
  throw new Error('Tool call timeout');
}