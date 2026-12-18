import { createMiddleware } from 'hono/factory';
import { routes, type RouteDefinition } from '@senars/contract/routes';
import { z } from 'zod';

export function createContractValidationMiddleware() {
  return createMiddleware(async (c, next) => {
    const routeKey = findMatchingRoute(c.req.method, c.req.path);
    if (!routeKey) {
      return await next();
    }

    const route = routes[routeKey] as RouteDefinition;

    try {
      if (route.params) {
        const paramResult = route.params.safeParse(c.req.param());
        if (!paramResult.success) {
          return c.json({ error: 'Invalid path parameters', details: paramResult.error.flatten() }, 400);
        }
      }

      if (route.query) {
        const queryResult = route.query.safeParse(Object.fromEntries(c.req.query()));
        if (!queryResult.success) {
          return c.json({ error: 'Invalid query parameters', details: queryResult.error.flatten() }, 400);
        }
      }

      if (route.request && ['post', 'put', 'patch'].includes(route.method)) {
        const body = await c.req.json().catch(() => ({}));
        const bodyResult = route.request.safeParse(body);
        if (!bodyResult.success) {
          return c.json({ error: 'Invalid request body', details: bodyResult.error.flatten() }, 400);
        }
      }
    } catch (error) {
      return c.json({ error: 'Validation error', details: String(error) }, 400);
    }

    await next();
  });
}

function findMatchingRoute(method: string, path: string): keyof typeof routes | null {
  const normalizedMethod = method.toLowerCase();
  const pathParts = path.split('/').filter(Boolean);

  for (const [key, route] of Object.entries(routes)) {
    if (route.method !== normalizedMethod) continue;

    const routeParts = route.path.split('/').filter(Boolean);
    if (routeParts.length !== pathParts.length) continue;

    let matches = true;
    for (let i = 0; i < routeParts.length; i++) {
      if (routeParts[i].startsWith(':')) continue;
      if (routeParts[i] !== pathParts[i]) {
        matches = false;
        break;
      }
    }
    if (matches) return key as keyof typeof routes;
  }

  return null;
}