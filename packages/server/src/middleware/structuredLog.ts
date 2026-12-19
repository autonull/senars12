import { createMiddleware } from 'hono/factory';
import { createLogger, registerLogEnricher } from '@senars/util/logger';
import { getTenantId } from '../tenant/isolation';

const logger = createLogger({ scope: 'server:structured-log', format: 'json' });

export function createStructuredLoggingMiddleware(): ReturnType<typeof createMiddleware> {
  return createMiddleware(async (c, next) => {
    const tenantId = getTenantId(c);
    const requestId = c.res.headers.get('x-request-id') ?? 'unknown';
    const capability = c.req.path.split('/')[2] ?? 'unknown'; // e.g., /v1/capability/...

    const previousEnricher = (globalThis as any).__logEnricher;
    registerLogEnricher(() => ({
      requestId,
      tenantId,
      capability,
      ...previousEnricher?.(),
    }));

    const start = Date.now();
    try {
      await next();
    } finally {
      const duration = Date.now() - start;
      logger.info('HTTP request', {
        method: c.req.method,
        path: c.req.path,
        status: c.res.status,
        durationMs: duration,
        requestId,
        tenantId,
        capability,
      });
      registerLogEnricher(previousEnricher);
    }
  });
}

export function configureProductionLogging(): void {
  const rootLogger = createLogger({ 
    scope: 'root', 
    format: process.env.NODE_ENV === 'production' ? 'json' : 'text' 
  });
  // Re-export configured logger
  Object.assign(globalThis, { __rootLogger: rootLogger });
}