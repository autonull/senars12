import { createMiddleware } from 'hono/factory';
import { createGateRegistry } from '@senars/governance/gates';

interface RateLimitConfig {
  windowMs?: number;
  maxRequests?: number;
  keyGenerator?: (c: any) => string;
  skipSuccessfulRequests?: boolean;
  skipFailedRequests?: boolean;
}

interface RateLimitInfo {
  count: number;
  resetTime: number;
  blocked: boolean;
}

const rateLimitStore = new Map<string, RateLimitInfo>();

export function createRateLimitMiddleware(config: RateLimitConfig = {}) {
  const {
    windowMs = 60000,
    maxRequests = 100,
    keyGenerator = (c) => c.req.header('x-forwarded-for') || c.req.header('x-real-ip') || 'unknown',
    skipSuccessfulRequests = false,
    skipFailedRequests = false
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
  });
}

export function clearRateLimitStore(): void {
  rateLimitStore.clear();
}

export function getRateLimitInfo(key: string): RateLimitInfo | undefined {
  return rateLimitStore.get(key);
}