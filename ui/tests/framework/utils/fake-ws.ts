import { connect, disconnect } from '../../../src/client/core/ws-client';

export class FakeSocket {
  static readonly OPEN = 1;
  readonly readyState = 1;
  onopen: (() => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onmessage: (() => void) | null = null;
  constructor() {
    sockets.push(this);
  }
  send(text: string): void {
    frames.push(JSON.parse(text) as Record<string, unknown>);
  }
  close(): void {}
}

export const frames: Record<string, unknown>[] = [];
export const sockets: FakeSocket[] = [];
let originalWebSocket: typeof WebSocket;

export function startFakeWs(): void {
  frames.length = 0;
  sockets.length = 0;
  originalWebSocket = globalThis.WebSocket;
  globalThis.WebSocket = FakeSocket as unknown as typeof WebSocket;
  connect();
}

export function stopFakeWs(): void {
  disconnect();
  globalThis.WebSocket = originalWebSocket;
}
