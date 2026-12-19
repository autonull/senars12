import { createMiddleware } from 'hono/factory';
import { createLogger } from '@senars/util/logger';
import { registerLogEnricher } from '@senars/util/logger';

const logger = createLogger({ scope: 'server:correlation' });

const CORRELATION_HEADER = 'x-request-id';
const RESPONSE_HEADER = 'x-request-id';

export function createCorrelationIdMiddleware() {
  return createMiddleware(async (c, next) => {
    const requestId = c.req.header(CORRELATION_HEADER) ?? crypto.randomUUID();
    
    c.res.headers.set(RESPONSE_HEADER, requestId);
    
    const previousEnricher = getLogEnricher();
    registerLogEnricher(() => ({
      requestId,
      ...previousEnricher?.(),
    }));

    try {
      await next();
    } finally {
      registerLogEnricher(previousEnricher);
    }
  });
}

function getLogEnricher(): (() => Record<string, unknown> | undefined) | undefined {
  return (globalThis as any).__logEnricher;
}

declare global {
  var __logEnricher: (() => Record<string, unknown> | undefined) | undefined;
}