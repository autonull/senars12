/**
 * Same-origin session sync for pop-outs and additional workspace windows.
 *
 * Dockview pop-outs share this page's JS realm (one atom graph, one WebSocket
 * owner); BroadcastChannel/localStorage is the fallback for any same-origin
 * window that needs to observe committed workspace state without opening a
 * second admission session.
 */
export const SESSION_CHANNEL = 'senars.workspace.session';
const STORAGE_KEY = 'senars.workspace.session.message';

export interface SessionMessage {
  readonly type: 'workspace-state';
  readonly state: unknown;
  readonly at: number;
}

type Listener = (message: SessionMessage) => void;

const listeners = new Set<Listener>();
let channel: BroadcastChannel | null = null;
let storageListenerBound = false;

const ensureChannel = (): BroadcastChannel | null => {
  if (channel) return channel;
  if (typeof BroadcastChannel === 'undefined') return null;
  channel = new BroadcastChannel(SESSION_CHANNEL);
  channel.addEventListener('message', (event: MessageEvent<SessionMessage>) => {
    for (const listener of listeners) listener(event.data);
  });
  return channel;
};

const bindStorage = (): void => {
  if (storageListenerBound || typeof window === 'undefined') return;
  storageListenerBound = true;
  window.addEventListener('storage', (event) => {
    if (event.key !== STORAGE_KEY || !event.newValue) return;
    try {
      const message = JSON.parse(event.newValue) as SessionMessage;
      for (const listener of listeners) listener(message);
    } catch {
      // Ignore malformed sibling messages.
    }
  });
};

/** Publish a committed state snapshot to same-origin siblings. */
export const publishSessionMessage = (type: SessionMessage['type'], data: unknown): void => {
  const message: SessionMessage = { type, state: data, at: Date.now() };
  ensureChannel()?.postMessage(message);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(message));
    }
  } catch {
    // Storage may be disabled; BroadcastChannel still delivered the message.
  }
};

/** Subscribe to sibling workspace-state messages; returns an unsubscribe function. */
export const subscribeSessionMessages = (listener: Listener): (() => void) => {
  ensureChannel();
  bindStorage();
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** True when this window owns the workspace admission/WebSocket session. */
export const isSessionOwner = (): boolean => typeof window !== 'undefined' && !window.opener;
