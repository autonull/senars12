import { createMiddleware } from 'hono/factory';
import { createLogger } from '@senars/util/logger';

const logger = createLogger({ scope: 'server:apikey' });

const API_KEY_HEADER = 'x-api-key';
const AUTH_HEADER = 'authorization';

interface ApiKeyConfig {
  apiKey?: string;
  headerName?: string;
  queryParam?: string;
}

export function createApiKeyMiddleware(config: ApiKeyConfig = {}) {
  const {
    apiKey: expectedKey,
    headerName = API_KEY_HEADER,
    queryParam = 'api_key'
  } = config;

  if (!expectedKey) {
    return createMiddleware(async (c, next) => {
      await next();
    });
  }

  return createMiddleware(async (c, next) => {
    const providedKey = c.req.header(headerName) 
      ?? c.req.header(AUTH_HEADER)?.replace(/^Bearer\s+/i, '')
      ?? c.req.query(queryParam);

    if (!providedKey) {
      logger.warn('API key missing', { path: c.req.path, ip: c.req.header('x-forwarded-for') });
      return c.json({ error: 'Unauthorized', message: 'API key required' }, 401);
    }

    if (providedKey !== expectedKey) {
      logger.warn('Invalid API key', { path: c.req.path, ip: c.req.header('x-forwarded-for') });
      return c.json({ error: 'Unauthorized', message: 'Invalid API key' }, 401);
    }

    await next();
  });
}

export interface RotatedApiKey {
  key: string;
  createdAt: number;
  expiresAt: number;
  name: string;
  active: boolean;
}

const keyStore = new Map<string, RotatedApiKey>();
const KEY_TTL_MS = 90 * 24 * 60 * 60 * 1000; // 90 days

export function generateApiKey(name: string = 'default'): RotatedApiKey {
  const now = Date.now();
  const key = `sk_${crypto.randomUUID().replace(/-/g, '')}`;
  const rotatedKey: RotatedApiKey = {
    key,
    createdAt: now,
    expiresAt: now + KEY_TTL_MS,
    name,
    active: true,
  };
  keyStore.set(key, rotatedKey);
  return rotatedKey;
}

export function validateApiKey(key: string): RotatedApiKey | null {
  const rotatedKey = keyStore.get(key);
  if (!rotatedKey) return null;
  if (!rotatedKey.active) return null;
  if (rotatedKey.expiresAt < Date.now()) return null;
  return rotatedKey;
}

export function revokeApiKey(key: string): boolean {
  const rotatedKey = keyStore.get(key);
  if (!rotatedKey) return false;
  rotatedKey.active = false;
  return true;
}

export function listApiKeys(): RotatedApiKey[] {
  return Array.from(keyStore.values()).filter(k => k.active && k.expiresAt > Date.now());
}

export function cleanupExpiredKeys(): number {
  let count = 0;
  const now = Date.now();
  for (const [key, rotatedKey] of keyStore) {
    if (rotatedKey.expiresAt < now) {
      keyStore.delete(key);
      count++;
    }
  }
  return count;
}

setInterval(cleanupExpiredKeys, 24 * 60 * 60 * 1000);