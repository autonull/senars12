import { createLogger } from '@senars/util/logger';

const logger = createLogger({ scope: 'client:transport' });

export interface TransportConfig {
  url: string;
  tenantId?: string;
  reconnect?: boolean;
  minReconnectInterval?: number;
  maxReconnectInterval?: number;
  reconnectJitter?: number;
  heartbeatInterval?: number;
}

export type TransportEventType = 
  | 'connecting'
  | 'connected'
  | 'disconnected'
  | 'error'
  | 'message'
  | 'reconnecting'
  | 'reconnect_failed';

export interface TransportEvent {
  type: TransportEventType;
  data?: any;
  error?: Error;
}

export type TransportEventHandler = (event: TransportEvent) => void;

interface PendingRequest {
  resolve: (value: any) => void;
  reject: (error: Error) => void;
  timeout: ReturnType<typeof setTimeout>;
}

export class TransportManager {
  private ws: WebSocket | null = null;
  private config: Required<TransportConfig>;
  private eventHandlers = new Set<TransportEventHandler>();
  private pendingRequests = new Map<string, PendingRequest>();
  private reconnectAttempt = 0;
  private reconnectTimer?: ReturnType<typeof setTimeout>;
  private heartbeatTimer?: ReturnType<typeof setInterval>;
  private isIntentionalClose = false;
  private requestId = 0;

  constructor(config: TransportConfig) {
    this.config = {
      url: config.url,
      tenantId: config.tenantId ?? 'default',
      reconnect: config.reconnect ?? true,
      minReconnectInterval: config.minReconnectInterval ?? 1000,
      maxReconnectInterval: config.maxReconnectInterval ?? 30000,
      reconnectJitter: config.reconnectJitter ?? 0.3,
      heartbeatInterval: config.heartbeatInterval ?? 30000,
    };
  }

  on(handler: TransportEventHandler): () => void {
    this.eventHandlers.add(handler);
    return () => this.eventHandlers.delete(handler);
  }

  private emit(event: TransportEvent): void {
    for (const handler of this.eventHandlers) {
      try {
        handler(event);
      } catch (error) {
        logger.error('Transport event handler error', error);
      }
    }
  }

  connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      if (this.ws?.readyState === WebSocket.OPEN) {
        resolve();
        return;
      }

      this.isIntentionalClose = false;
      this.emit({ type: 'connecting' });

      const url = new URL(this.config.url);
      url.searchParams.set('tenant', this.config.tenantId);

      this.ws = new WebSocket(url.toString());

      this.ws.onopen = () => {
        this.reconnectAttempt = 0;
        this.startHeartbeat();
        this.emit({ type: 'connected' });
        resolve();
      };

      this.ws.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data);
          this.handleMessage(message);
        } catch (error) {
          logger.warn('Failed to parse WS message', { error: String(error) });
        }
      };

      this.ws.onclose = (event) => {
        this.stopHeartbeat();
        this.emit({ 
          type: 'disconnected', 
          data: { code: event.code, reason: event.reason, wasClean: event.wasClean } 
        });

        if (!this.isIntentionalClose && this.config.reconnect) {
          this.scheduleReconnect();
        }
      };

      this.ws.onerror = (event) => {
        this.emit({ type: 'error', error: new Error('WebSocket error') });
        // Don't reject here - onclose will handle it
      };

      // Timeout for initial connection
      setTimeout(() => {
        if (this.ws?.readyState !== WebSocket.OPEN) {
          this.ws?.close();
          reject(new Error('Connection timeout'));
        }
      }, 10000);
    });
  }

  private handleMessage(message: any): void {
    // Handle request-response pattern
    if (message.id && this.pendingRequests.has(message.id)) {
      const pending = this.pendingRequests.get(message.id)!;
      this.pendingRequests.delete(message.id);
      clearTimeout(pending.timeout);
      
      if (message.error) {
        pending.reject(new Error(message.error));
      } else {
        pending.resolve(message.result);
      }
      return;
    }

    // Handle pong
    if (message.type === 'pong') {
      // Heartbeat response received
      return;
    }

    // Emit all other messages
    this.emit({ type: 'message', data: message });
  }

  private startHeartbeat(): void {
    this.heartbeatTimer = setInterval(() => {
      if (this.ws?.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ type: 'ping', timestamp: Date.now() }));
      }
    }, this.config.heartbeatInterval);
  }

  private stopHeartbeat(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = undefined;
    }
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer) return;

    const baseInterval = Math.min(
      this.config.minReconnectInterval * Math.pow(2, this.reconnectAttempt),
      this.config.maxReconnectInterval
    );
    
    const jitter = baseInterval * this.config.reconnectJitter * Math.random();
    const interval = Math.floor(baseInterval + jitter);

    this.reconnectAttempt++;
    this.emit({ type: 'reconnecting', data: { attempt: this.reconnectAttempt, interval } });

    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = undefined;
      this.connect().catch(() => {
        // Connection failed, will retry on next scheduleReconnect call
      });
    }, interval);
  }

  async request<T>(message: Omit<any, 'id'>, timeoutMs = 10000): Promise<T> {
    if (this.ws?.readyState !== WebSocket.OPEN) {
      throw new Error('Not connected');
    }

    const id = `${++this.requestId}-${Date.now()}`;
    const fullMessage = { ...message, id };

    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        this.pendingRequests.delete(id);
        reject(new Error('Request timeout'));
      }, timeoutMs);

      this.pendingRequests.set(id, { resolve, reject, timeout });

      this.ws!.send(JSON.stringify(fullMessage));
    });
  }

  send(message: any): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(message));
    }
  }

  subscribe(topic: string): void {
    this.send({ type: 'subscribe', topic });
  }

  unsubscribe(topic: string): void {
    this.send({ type: 'unsubscribe', topic });
  }

  disconnect(): void {
    this.isIntentionalClose = true;
    this.config.reconnect = false;
    
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = undefined;
    }
    
    this.stopHeartbeat();
    
    if (this.ws) {
      this.ws.close(1000, 'Client disconnect');
      this.ws = null;
    }
  }

  getState(): 'connecting' | 'connected' | 'disconnected' {
    if (!this.ws) return 'disconnected';
    switch (this.ws.readyState) {
      case WebSocket.CONNECTING: return 'connecting';
      case WebSocket.OPEN: return 'connected';
      default: return 'disconnected';
    }
  }
}

export function createTransport(config: TransportConfig): TransportManager {
  return new TransportManager(config);
}