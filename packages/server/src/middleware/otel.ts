import { createMiddleware } from 'hono/factory';
import { getTracer, initOtel, shutdownOtel } from '@senars/otel';
import { createLogger } from '@senars/util/logger';

const logger = createLogger({ scope: 'server:otel' });

let otelInitialized = false;

export interface OtelMiddlewareConfig {
  serviceName?: string;
  otlpEndpoint?: string;
  enabled?: boolean;
}

export function createOtelMiddleware(config: OtelMiddlewareConfig = {}) {
  return createMiddleware(async (c, next) => {
    if (!otelInitialized) {
      await initOtel({
        serviceName: config.serviceName ?? 'senars-server',
        otlpEndpoint: config.otlpEndpoint,
        enabled: config.enabled ?? true,
      });
      otelInitialized = true;
      logger.info('OTel initialized', { serviceName: config.serviceName });
    }

    const tracer = getTracer('senars.server');
    const route = c.req.path;
    const method = c.req.method;

    return tracer.startActiveSpan(`${method} ${route}`, { kind: 1 }, async (span) => {
      try {
        // Add request attributes
        span.setAttribute('http.method', method);
        span.setAttribute('http.route', route);
        span.setAttribute('http.scheme', c.req.header('x-forwarded-proto') ?? 'http');
        span.setAttribute('http.target', c.req.url);
        span.setAttribute('net.host.port', c.env?.PORT ?? 3000);

        await next();

        span.setAttribute('http.status_code', c.res.status);
        span.setStatus({ code: 1 }); // OK
      } catch (error) {
        span.setStatus({ code: 2, message: error instanceof Error ? error.message : String(error) });
        span.recordException(error as Error);
        throw error;
      } finally {
        span.end();
      }
    });
  });
}

export async function shutdownOtelMiddleware(): Promise<void> {
  await shutdownOtel();
  otelInitialized = false;
}