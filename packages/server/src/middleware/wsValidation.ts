import { createMiddleware } from 'hono/factory';
import { createLogger } from '@senars/util/logger';
import { IncomingFromClient } from '@senars/protocol/unions';
import { z } from 'zod';

const logger = createLogger({ scope: 'server:ws-validation' });

const WS_VALIDATION_ENABLED = process.env.WS_VALIDATION !== 'false';

const subscriptionSchema = z.object({
  type: z.literal('subscribe'),
  topic: z.string(),
});

const unsubscriptionSchema = z.object({
  type: z.literal('unsubscribe'),
  topic: z.string(),
});

const pingSchema = z.object({
  type: z.literal('ping'),
});

const pongSchema = z.object({
  type: z.literal('pong'),
  timestamp: z.number().optional(),
});

const controlSchemas = z.discriminatedUnion('type', [
  subscriptionSchema,
  unsubscriptionSchema,
  pingSchema,
  pongSchema,
]);

const IncomingClientMessage = z.union([IncomingFromClient, controlSchemas]);

export function createWsValidationMiddleware() {
  if (!WS_VALIDATION_ENABLED) {
    return createMiddleware(async (c, next) => {
      await next();
    });
  }

  return createMiddleware(async (c, next) => {
    if (c.req.path !== '/v1/ws') {
      return await next();
    }

    try {
      const body = await c.req.json();
      const result = IncomingClientMessage.safeParse(body);
      
      if (!result.success) {
        logger.warn('Invalid WS message', { 
          errors: result.error.flatten().fieldErrors,
          path: c.req.path 
        });
        return c.json({ 
          error: 'Invalid WebSocket message format',
          details: result.error.flatten(),
        }, 400);
      }

      c.set('validatedWsMessage', result.data);
      await next();
    } catch (error) {
      if (error instanceof z.ZodError) {
        logger.warn('WS validation error', { errors: error.flatten().fieldErrors });
        return c.json({ error: 'Invalid WebSocket message format', details: error.flatten() }, 400);
      }
      if (error instanceof SyntaxError) {
        logger.warn('Invalid JSON in WS message');
        return c.json({ error: 'Invalid JSON' }, 400);
      }
      throw error;
    }
  });
}

export function validateWsMessage(message: unknown): { success: boolean; data?: any; error?: z.ZodError } {
  const result = IncomingClientMessage.safeParse(message);
  return {
    success: result.success,
    data: result.success ? result.data : undefined,
    error: result.success ? undefined : result.error,
  };
}

export { IncomingFromClient, IncomingClientMessage };