import type { ConnectionStatusFrame } from '@senars/protocol/index';

/** Minimal connection view shared by UI inspection and configuration handlers. */
export interface ConnectionLike {
  readonly id: string;
  readonly name: string;
  readonly type: string;
  readonly state: ConnectionStatusFrame['state'];
  getStatus(): { state: ConnectionStatusFrame['state']; messageCount: number; errorCount: number };
}

export interface ConnectionReader {
  getConnections(): ReadonlyMap<string, ConnectionLike>;
}

export interface ConnectionManagerLike extends ConnectionReader {
  getConnection(id: string): ConnectionLike | undefined;
  enableConnection(id: string): Promise<void>;
  disableConnection(id: string): Promise<void>;
}
