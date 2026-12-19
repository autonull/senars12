import { createHash } from 'crypto';

export function mergeArraysById<T extends { id?: string }>(
  base: T[],
  incoming: T[]
): T[] {
  const map = new Map<string, T>();
  for (const item of base) {
    const key = item.id ?? JSON.stringify(item);
    map.set(key, item);
  }
  for (const item of incoming) {
    const key = item.id ?? JSON.stringify(item);
    map.set(key, item);
  }
  return Array.from(map.values());
}

export function mergeObjects<T extends Record<string, unknown>>(
  base: T,
  incoming: Partial<T>
): T {
  return { ...base, ...incoming };
}

export interface ChecksummableState {
  version: number;
  timestamp: number;
  tenantId: string;
  sessionId: string;
  subsystems: Record<string, unknown>;
}

export function computeChecksum(state: ChecksummableState): string {
  const hash = createHash('sha256');
  const content = JSON.stringify({
    version: state.version,
    timestamp: state.timestamp,
    tenantId: state.tenantId,
    sessionId: state.sessionId,
    subsystems: state.subsystems
  });
  hash.update(content);
  return hash.digest('hex').slice(0, 16);
}