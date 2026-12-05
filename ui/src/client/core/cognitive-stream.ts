import { derived } from '../framework/derived';
import { atom } from '../kernel/state';

/**
 * Cognitive Stream Client - connects to /cognitive-stream WebSocket endpoint
 * for real-time cognitive event streaming (O4: Real-time UI integration).
 */

function resolveCognitiveStreamUrl(): string {
  if (typeof location === 'undefined') return 'ws://localhost/cognitive-stream';
  const scheme = location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${scheme}//${location.host}/cognitive-stream`;
}

type CognitiveEvent = {
  type: string;
  timestamp: number;
  correlationId: string;
  engine: string;
  payload: Record<string, unknown>;
};

type CognitiveEventFrame = {
  type: 'cognitive.events';
  events: CognitiveEvent[];
};

interface CognitiveStreamState {
  status: 'disconnected' | 'connecting' | 'connected' | 'reconnecting';
  lastEvent: CognitiveEvent | null;
  eventCount: number;
  eventsByType: Record<string, number>;
}

const initialState: CognitiveStreamState = {
  status: 'disconnected',
  lastEvent: null,
  eventCount: 0,
  eventsByType: {},
};

let socket: WebSocket | null = null;
let reconnectAttempt = 0;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
const RECONNECT_BASE_MS = 500;
const RECONNECT_MAX_MS = 10_000;
const MAX_RECONNECT_ATTEMPTS = 20;

const $state = atom<CognitiveStreamState>(initialState);

/** Atom for derived values */
export const $cognitiveStreamStatus = derived($state, (s) => s.status);
export const $cognitiveStreamLastEvent = derived($state, (s) => s.lastEvent);
export const $cognitiveStreamEventCount = derived($state, (s) => s.eventCount);
export const $cognitiveStreamEventsByType = derived($state, (s) => s.eventsByType);

/** Subscribe to state changes */
export function subscribeCognitiveStream(
  listener: (state: CognitiveStreamState) => void
): () => void {
  return $state.subscribe(listener);
}

/** Get current state */
export function getCognitiveStreamState(): CognitiveStreamState {
  return $state.get();
}

function getBackoffDelay(attempt: number): number {
  return Math.min(RECONNECT_MAX_MS, RECONNECT_BASE_MS * 2 ** attempt);
}

export function connectCognitiveStream(): void {
  if (socket?.readyState === WebSocket.OPEN || socket?.readyState === WebSocket.CONNECTING) {
    return; // Already connected or connecting
  }

  $state.set({ ...$state.get(), status: 'connecting' });
  const ws = new WebSocket(resolveCognitiveStreamUrl());
  socket = ws;

  const isCurrent = () => socket === ws;

  ws.onopen = () => {
    if (!isCurrent()) return;
    reconnectAttempt = 0;
    $state.set({ ...$state.get(), status: 'connected' });
  };

  ws.onmessage = (ev) => {
    if (!isCurrent()) return;
    let frame: CognitiveEventFrame;
    try {
      frame = JSON.parse(ev.data as string);
    } catch {
      console.error('[CognitiveStream] Dropped non-JSON frame');
      return;
    }

    if (frame.type === 'cognitive.events' && Array.isArray(frame.events)) {
      const currentState = $state.get();
      let newState = { ...currentState, eventCount: currentState.eventCount + frame.events.length };
      const eventsByType = { ...currentState.eventsByType };

      for (const event of frame.events) {
        newState = { ...newState, lastEvent: event };
        eventsByType[event.type] = (eventsByType[event.type] || 0) + 1;
      }

      newState = { ...newState, eventsByType };
      $state.set(newState);
    }
  };

  ws.onclose = () => {
    if (!isCurrent()) return;
    $state.set({ ...$state.get(), status: 'reconnecting' });
    scheduleReconnect();
  };

  ws.onerror = () => ws.close();
}

function scheduleReconnect(): void {
  if (reconnectTimer) return;
  if (reconnectAttempt >= MAX_RECONNECT_ATTEMPTS) {
    $state.set({ ...$state.get(), status: 'disconnected' });
    return;
  }
  const delay = getBackoffDelay(reconnectAttempt++);
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    connectCognitiveStream();
  }, delay);
}

export function disconnectCognitiveStream(): void {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  socket?.close();
  socket = null;
  reconnectAttempt = 0;
  $state.set({ ...$state.get(), status: 'disconnected' });
}

export function reconnectCognitiveStream(): void {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  socket?.close();
  socket = null;
  reconnectAttempt = 0;
  connectCognitiveStream();
}
