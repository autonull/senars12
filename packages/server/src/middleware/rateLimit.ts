import { createMiddleware } from 'hono/factory';
import { createGateRegistry } from '@senars/governance/gates';
import { createLogger } from '@senars/util/logger';
import { mkdirSync, existsSync, appendFileSync, readFileSync, writeFileSync, readdirSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';

const logger = createLogger({ scope: 'server:ratelimit' });

const DATA_DIR = join(process.cwd(), 'data', 'rate-limits');
const PERSIST_INTERVAL_MS = 30000; // Persist every 30 seconds
const CLEANUP_INTERVAL_MS = 300000; // Cleanup expired entries every 5 minutes

interface RateLimitConfig {
  windowMs?: number;
  maxRequests?: number;
  keyGenerator?: (c: any) => string;
  skipSuccessfulRequests?: boolean;
  skipFailedRequests?: boolean;
  persist?: boolean;
}

interface RateLimitInfo {
  count: number;
  resetTime: number;
  blocked: boolean;
}

interface PersistedRateLimitEntry {
  key: string;
  count: number;
  resetTime: number;
  blocked: boolean;
  windowMs: number;
  maxRequests: number;
}

const rateLimitStore = new Map<string, RateLimitInfo>();
const persistQueue = new Map<string, PersistedRateLimitEntry>();

function ensureDataDir(): void {
  if (!existsSync(DATA_DIR)) {
    mkdirSync(DATA_DIR, { recursive: true });
  }
}

function loadPersistedData(): void {
  ensureDataDir();
  try {
    const files = readdirSync(DATA_DIR).filter(f => f.endsWith('.jsonl'));
    const now = Date.now();
    let loaded = 0;
    for (const file of files) {
      const filePath = join(DATA_DIR, file);
      const content = readFileSync(filePath, 'utf-8');
      for (const line of content.split('\n')) {
        if (!line.trim()) continue;
        try {
          const entry: PersistedRateLimitEntry = JSON.parse(line);
          if (entry.resetTime > now) {
            rateLimitStore.set(entry.key, {
              count: entry.count,
              resetTime: entry.resetTime,
              blocked: entry.blocked,
            });
            loaded++;
          }
        } catch {
          // Skip invalid lines
        }
      }
    }
    if (loaded > 0) {
      logger.info('Loaded persisted rate limits', { entries: loaded });
    }
  } catch (error) {
    logger.warn('Failed to load persisted rate limits', { error: String(error) });
  }
}

function persistEntry(entry: PersistedRateLimitEntry): void {
  ensureDataDir();
  const fileName = `ratelimit-${new Date().toISOString().split('T')[0]}.jsonl`;
  const filePath = join(DATA_DIR, fileName);
  const line = JSON.stringify(entry) + '\n';
  appendFileSync(filePath, line);
  persistQueue.set(entry.key, entry);
}

function flushPersistQueue(): void {
  for (const entry of persistQueue.values()) {
    persistEntry(entry);
  }
  persistQueue.clear();
}

function cleanupExpiredFiles(): void {
  ensureDataDir();
  try {
    const files = readdirSync(DATA_DIR).filter(f => f.endsWith('.jsonl'));
    const now = Date.now();
    const maxAge = 7 * 24 * 60 * 60 * 1000; // 7 days
    for (const file of files) {
      const match = file.match(/ratelimit-(\d{4}-\d{2}-\d{2})\.jsonl/);
      if (match?.[1]) {
        const fileDate = new Date(match[1]).getTime();
        if (now - fileDate > maxAge) {
          unlinkSync(join(DATA_DIR, file));
          logger.debug('Deleted expired rate limit file', { file });
        }
      }
    }
  } catch (error) {
    logger.warn('Failed to cleanup rate limit files', { error: String(error) });
  }
}

// Initialize persistence
loadPersistedData();
setInterval(flushPersistQueue, PERSIST_INTERVAL_MS);
setInterval(cleanupExpiredFiles, CLEANUP_INTERVAL_MS);

export function createRateLimitMiddleware(config: RateLimitConfig = {}) {
  const {
    windowMs = 60000,
    maxRequests = 100,
    keyGenerator = (c): string => c.req.header('x-forwarded-for') ?? c.req.header('x-real-ip') ?? 'unknown',
    skipSuccessfulRequests = false,
    skipFailedRequests = false,
    persist = true
  } = config;

  return createMiddleware(async (c, next) => {
    const key = keyGenerator(c);
    const now = Date.now();
    const windowStart = now - windowMs;

    let info = rateLimitStore.get(key);
    if (!info || info.resetTime < now) {
      info = { count: 0, resetTime: now + windowMs, blocked: false };
      rateLimitStore.set(key, info);
    }

    if (info.blocked && info.resetTime > now) {
      const retryAfter = Math.ceil((info.resetTime - now) / 1000);
      c.res.headers.set('Retry-After', retryAfter.toString());
      return c.json({ error: 'Too Many Requests', retryAfter }, 429);
    }

    info.count++;

    if (info.count > maxRequests) {
      info.blocked = true;
      const retryAfter = Math.ceil((info.resetTime - now) / 1000);
      c.res.headers.set('Retry-After', retryAfter.toString());
      return c.json({ error: 'Too Many Requests', retryAfter }, 429);
    }

    c.res.headers.set('X-RateLimit-Limit', maxRequests.toString());
    c.res.headers.set('X-RateLimit-Remaining', Math.max(0, maxRequests - info.count).toString());
    c.res.headers.set('X-RateLimit-Reset', Math.ceil(info.resetTime / 1000).toString());

    await next();

    if (skipSuccessfulRequests && c.res.status < 400) {
      info.count--;
    }
    if (skipFailedRequests && c.res.status >= 400) {
      info.count--;
    }

    if (persist) {
      persistQueue.set(key, {
        key,
        count: info.count,
        resetTime: info.resetTime,
        blocked: info.blocked,
        windowMs,
        maxRequests,
      });
    }
  });
}

export function createTenantRateLimitMiddleware(
  getTenantId: (c: any) => string | undefined,
  defaultLimits: Record<string, { windowMs: number; maxRequests: number }> = {}
) {
  return createMiddleware(async (c, next) => {
    const tenantId = getTenantId(c);
    if (!tenantId) {
      return await next();
    }

    const limits = defaultLimits[tenantId] || { windowMs: 60000, maxRequests: 1000 };
    const key = `tenant:${tenantId}`;
    const now = Date.now();
    const windowStart = now - limits.windowMs;

    let info = rateLimitStore.get(key);
    if (!info || info.resetTime < now) {
      info = { count: 0, resetTime: now + limits.windowMs, blocked: false };
      rateLimitStore.set(key, info);
    }

    if (info.blocked && info.resetTime > now) {
      const retryAfter = Math.ceil((info.resetTime - now) / 1000);
      c.res.headers.set('Retry-After', retryAfter.toString());
      return c.json({ error: 'Tenant rate limit exceeded', retryAfter }, 429);
    }

    info.count++;

    if (info.count > limits.maxRequests) {
      info.blocked = true;
      const retryAfter = Math.ceil((info.resetTime - now) / 1000);
      c.res.headers.set('Retry-After', retryAfter.toString());
      return c.json({ error: 'Tenant rate limit exceeded', retryAfter }, 429);
    }

    c.res.headers.set('X-RateLimit-Limit', limits.maxRequests.toString());
    c.res.headers.set('X-RateLimit-Remaining', Math.max(0, limits.maxRequests - info.count).toString());
    c.res.headers.set('X-RateLimit-Reset', Math.ceil(info.resetTime / 1000).toString());

    await next();

    persistQueue.set(key, {
      key,
      count: info.count,
      resetTime: info.resetTime,
      blocked: info.blocked,
      windowMs: limits.windowMs,
      maxRequests: limits.maxRequests,
    });
  });
}

export function clearRateLimitStore(): void {
  rateLimitStore.clear();
  persistQueue.clear();
}

export function getRateLimitInfo(key: string): RateLimitInfo | undefined {
  return rateLimitStore.get(key);
}

export function getRateLimitStoreSize(): number {
  return rateLimitStore.size;
}

export function forcePersist(): void {
  flushPersistQueue();
}